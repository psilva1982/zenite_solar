package main

import (
	"bufio"
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"io"
	"log/slog"
	"net"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
	"testing/synctest"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

const pushToken = "ExponentPushToken[the-phone]"

// noticeTime is 20:00 at the plant, on the day of plantNow.
var noticeTime = plantNow.Add(9 * time.Hour)

type pushMessage struct{ To, Title, Body string }

// fakeExpo accepts every message and keeps it.
type fakeExpo struct {
	*httptest.Server
	messages []pushMessage
}

func newFakeExpo(t *testing.T) *fakeExpo {
	f := &fakeExpo{}
	f.Server = httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var sent []pushMessage
		if r.URL.Path != "/send" || json.NewDecoder(r.Body).Decode(&sent) != nil {
			w.WriteHeader(http.StatusBadRequest)
			return
		}
		f.messages = append(f.messages, sent...)
		ticket := `{"status":"ok","id":"the-ticket"}`
		_, _ = io.WriteString(w, `{"data":[`+strings.Repeat(ticket+",", len(sent)-1)+ticket+`]}`)
	}))
	t.Cleanup(f.Close)
	return f
}

func (a *testAPI) registerPhone() {
	a.t.Helper()
	code, body := a.do("PUT", "/v1/sessions/current/push-device", `{"pushToken":"`+pushToken+`"}`)
	require.Equal(a.t, http.StatusNoContent, code, body)
}

func TestNoticeReachesThePhone(t *testing.T) {
	api := newTestAPI(t, nil)
	api.login()
	api.registerPhone()
	before := api.log.String()
	require.NoError(t, api.notifier.Run(t.Context()))
	assert.Equal(t, before, api.log.String(), "nothing is due at 11:00, so there is nothing to tell")
	require.Empty(t, api.expo.messages)

	api.setNow(noticeTime)
	require.NoError(t, api.notifier.Run(t.Context()))

	want := []pushMessage{{
		To: pushToken, Title: "Hoje, até 10:58: 7,7 kWh",
		Body: "O coletor parou de enviar dados. Confira o Wi-Fi de casa.",
	}}
	assert.Equal(t, want, api.expo.messages)

	sent := api.log.String()
	assert.Contains(t, sent, "notice sent")
	api.setNow(noticeTime.Add(time.Minute))
	require.NoError(t, api.notifier.Run(t.Context()))
	assert.Equal(t, want, api.expo.messages, "each notice goes out once")
	assert.Equal(t, sent, api.log.String())
	assert.NotContains(t, sent, pushToken)
}

// The API also starts its routine in the tests of runServe, whose database is empty and whose clock is the real one.
func TestNothingIsSentBeforeTheLogin(t *testing.T) {
	api := newTestAPI(t, nil)

	// The last one is the first day of a month, when both notices are due.
	for _, now := range []time.Time{noticeTime, noticeTime.AddDate(0, 0, 3)} {
		api.setNow(now)
		require.NoError(t, api.notifier.Run(t.Context()))
	}

	assert.Empty(t, api.expo.messages)
	assert.Zero(t, api.solarman.calls.Load())
	assert.Empty(t, api.log.String())
}

func TestNoticesAndRoutesShareTheWaitAfterAFailure(t *testing.T) {
	api := newTestAPI(t, nil)
	api.login()
	api.registerPhone()
	api.setNow(noticeTime)
	api.solarman.down.Store(true)
	code, body := api.do("GET", "/v1/overview", "")
	require.Equal(t, http.StatusBadGateway, code, body)
	calls := api.solarman.calls.Load()

	require.NoError(t, api.notifier.Run(t.Context()))

	assert.Equal(t, calls, api.solarman.calls.Load(), "the route has just seen Solarman fail")
	assert.Empty(t, api.expo.messages)
	api.solarman.down.Store(false)
	api.setNow(noticeTime.Add(5 * time.Minute))
	require.NoError(t, api.notifier.Run(t.Context()))
	assert.Len(t, api.expo.messages, 1)
}

func TestRepeat(t *testing.T) {
	quiet := slog.New(slog.DiscardHandler)

	t.Run("runs now and at each interval", func(t *testing.T) {
		synctest.Test(t, func(t *testing.T) {
			ctx, cancel := context.WithTimeout(t.Context(), 150*time.Second)
			defer cancel()
			start := time.Now()
			var ran []time.Duration

			repeat(ctx, time.Minute, func(context.Context) error {
				ran = append(ran, time.Since(start))
				return nil
			}, quiet)

			assert.Equal(t, []time.Duration{0, time.Minute, 2 * time.Minute}, ran)
			assert.Equal(t, 150*time.Second, time.Since(start), "it stops at once between two passes")
		})
	})

	t.Run("a late pass delays the next one", func(t *testing.T) {
		synctest.Test(t, func(t *testing.T) {
			ctx, cancel := context.WithTimeout(t.Context(), 130*time.Second)
			defer cancel()
			start := time.Now()
			var ran []time.Duration
			running := 0

			repeat(ctx, time.Minute, func(context.Context) error {
				running++
				defer func() { running-- }()
				assert.Equal(t, 1, running)
				ran = append(ran, time.Since(start))
				if len(ran) == 1 {
					time.Sleep(100 * time.Second)
				}
				return nil
			}, quiet)

			assert.Equal(t, []time.Duration{0, 100 * time.Second, 2 * time.Minute}, ran)
		})
	})

	t.Run("goes on after an error and a panic", func(t *testing.T) {
		synctest.Test(t, func(t *testing.T) {
			ctx, cancel := context.WithTimeout(t.Context(), 200*time.Second)
			defer cancel()
			var log bytes.Buffer
			var none []int
			ran := 0

			repeat(ctx, time.Minute, func(context.Context) error {
				ran++
				switch ran {
				case 1:
					return errors.New("the database is away")
				case 2:
					panic(errors.New("cannot send to " + pushToken))
				case 3:
					_ = none[ran]
				}
				return nil
			}, slog.New(slog.NewJSONHandler(&log, nil)))

			assert.Equal(t, 4, ran)
			lines := strings.Split(strings.TrimSpace(log.String()), "\n")
			require.Len(t, lines, 3, "a pass that goes well tells nothing")
			assert.Contains(t, lines[0], "the database is away")
			assert.Contains(t, lines[1], `"panic":"*errors.errorString"`)
			assert.Contains(t, lines[2], "index out of range [3] with length 0")
			for _, line := range lines[1:] {
				assert.Contains(t, line, "notices_test.go", "the stack tells where it was")
			}
			assert.NotContains(t, log.String(), "the-phone", "nobody knows what a panic carries")
		})
	})

	t.Run("lets the running pass finish", func(t *testing.T) {
		synctest.Test(t, func(t *testing.T) {
			ctx, cancel := context.WithTimeout(t.Context(), 70*time.Second)
			defer cancel()
			start := time.Now()
			ran := 0

			repeat(ctx, time.Minute, func(pass context.Context) error {
				ran++
				time.Sleep(90 * time.Second)
				require.Error(t, ctx.Err())
				assert.NoError(t, pass.Err())
				return nil
			}, quiet)

			assert.Equal(t, 1, ran, "the tick that came meanwhile starts nothing")
			assert.Equal(t, 90*time.Second, time.Since(start))
		})
	})

	t.Run("gives each pass two minutes", func(t *testing.T) {
		synctest.Test(t, func(t *testing.T) {
			ctx, cancel := context.WithTimeout(t.Context(), time.Second)
			defer cancel()
			start := time.Now()

			repeat(ctx, time.Minute, func(pass context.Context) error {
				<-pass.Done()
				return nil
			}, quiet)

			assert.Equal(t, 2*time.Minute, time.Since(start))
		})
	})
}

// memoryListener takes connections without the network, which would stop the clock of synctest.
type memoryListener struct {
	connections chan net.Conn
	closed      chan struct{}
	close       func()
}

func newMemoryListener() *memoryListener {
	closed := make(chan struct{})
	return &memoryListener{
		connections: make(chan net.Conn), closed: closed, close: sync.OnceFunc(func() { close(closed) }),
	}
}

func (l *memoryListener) Accept() (net.Conn, error) {
	select {
	case connection := <-l.connections:
		return connection, nil
	case <-l.closed:
		return nil, net.ErrClosed
	}
}

func (l *memoryListener) Close() error {
	l.close()
	return nil
}

func (l *memoryListener) Addr() net.Addr { return &net.UnixAddr{Name: "memory"} }

// request makes one request in the background and sends the status of the answer, or zero without one.
func (l *memoryListener) request() <-chan int {
	status := make(chan int, 1)
	client := &http.Client{Transport: &http.Transport{
		DisableKeepAlives: true,
		DialContext: func(context.Context, string, string) (net.Conn, error) {
			ours, theirs := net.Pipe()
			l.connections <- theirs
			return ours, nil
		},
	}}
	go func() {
		response, err := client.Get("http://memory/")
		if err != nil {
			status <- 0
			return
		}
		_ = response.Body.Close()
		status <- response.StatusCode
	}()
	return status
}

func TestServeStops(t *testing.T) {
	quiet := slog.New(slog.DiscardHandler)

	t.Run("after the running requests and the running pass", func(t *testing.T) {
		synctest.Test(t, func(t *testing.T) {
			ctx, interrupt := context.WithCancel(t.Context())
			listener := newMemoryListener()
			handler := http.HandlerFunc(func(http.ResponseWriter, *http.Request) { time.Sleep(8 * time.Second) })
			var passErr error
			exit := make(chan error, 1)
			go func() {
				exit <- serve(ctx, listener, handler, func(ctx context.Context) error {
					time.Sleep(9 * time.Second)
					passErr = ctx.Err()
					return nil
				}, quiet)
			}()
			status := listener.request()
			synctest.Wait()

			interrupt()
			start := time.Now()

			require.NoError(t, <-exit)
			assert.Equal(t, 9*time.Second, time.Since(start), "both waits happen at the same time")
			assert.NoError(t, passErr)
			assert.Equal(t, http.StatusOK, <-status)
		})
	})

	t.Run("within one limit, and leaves no pass behind", func(t *testing.T) {
		synctest.Test(t, func(t *testing.T) {
			ctx, interrupt := context.WithCancel(t.Context())
			listener := newMemoryListener()
			release := make(chan struct{})
			handler := http.HandlerFunc(func(http.ResponseWriter, *http.Request) { <-release })
			passEnded := false
			exit := make(chan error, 1)
			go func() {
				exit <- serve(ctx, listener, handler, func(ctx context.Context) error {
					<-ctx.Done()
					passEnded = true
					return ctx.Err()
				}, quiet)
			}()
			status := listener.request()
			synctest.Wait()

			interrupt()
			start := time.Now()

			require.ErrorIs(t, <-exit, context.DeadlineExceeded)
			assert.Equal(t, shutdownTimeout, time.Since(start))
			assert.True(t, passEnded, "the pool closes next")
			close(release)
			<-status
		})
	})

	t.Run("the notices when the listener breaks", func(t *testing.T) {
		synctest.Test(t, func(t *testing.T) {
			listener := newMemoryListener()
			ran, ended := 0, 0
			exit := make(chan error, 1)
			go func() {
				exit <- serve(t.Context(), listener, http.NotFoundHandler(), func(context.Context) error {
					ran++
					time.Sleep(3 * time.Second)
					ended++
					return nil
				}, quiet)
			}()
			time.Sleep(time.Minute + time.Second)

			listener.close()
			start := time.Now()

			require.ErrorIs(t, <-exit, net.ErrClosed)
			assert.Equal(t, 2*time.Second, time.Since(start), "the second pass was running")
			assert.Equal(t, 2, ran)
			assert.Equal(t, 2, ended)
		})
	})
}

// Without the tables the first pass fails, and the log shows that the API started it.
func TestServeLooksForNotices(t *testing.T) {
	ctx, interrupt := context.WithTimeout(t.Context(), 15*time.Second)
	defer interrupt()
	output, logs := io.Pipe()
	go func() {
		runServe(ctx, environment(map[string]string{
			"DATABASE_URL": serverURL, "SOLARMAN_APP_ID": "id", "SOLARMAN_APP_SECRET": "secret",
			"ALLOWED_EMAIL": "me@example.com", "HTTP_ADDR": "127.0.0.1:0",
		}), logs, io.Discard)
		_ = logs.Close()
	}()

	started := false
	for lines := bufio.NewScanner(output); lines.Scan(); {
		if strings.Contains(lines.Text(), "Looking for notices failed") {
			started = true
			interrupt()
		}
	}

	assert.True(t, started)
}

func TestNoNoticesWithoutThePort(t *testing.T) {
	taken, err := (&net.ListenConfig{}).Listen(t.Context(), "tcp", "127.0.0.1:0")
	require.NoError(t, err)
	defer func() { _ = taken.Close() }()

	err = listen(t.Context(), taken.Addr().String(), http.NotFoundHandler(), func(context.Context) error {
		t.Error("the API that has the port already looks for the notices")
		return nil
	}, slog.New(slog.DiscardHandler))

	assert.ErrorContains(t, err, "listen")
}
