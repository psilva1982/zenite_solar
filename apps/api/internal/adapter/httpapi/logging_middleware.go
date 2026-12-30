package httpapi

import (
	"fmt"
	"net/http"
	"runtime/debug"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"
)

// logRequests never logs bodies, headers or query strings, because they may hold secrets. It skips the health
// checks that go well: Docker makes one every 5 seconds.
func (s *server) logRequests(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		start := time.Now()
		wrapped := middleware.NewWrapResponseWriter(w, r.ProtoMajor)
		next.ServeHTTP(wrapped, r)
		route := chi.RouteContext(r.Context()).RoutePattern()
		if route == healthRoute && wrapped.Status() == http.StatusOK {
			return
		}
		s.Logger.InfoContext(r.Context(), "Request",
			"request_id", middleware.GetReqID(r.Context()),
			"method", r.Method,
			"route", route,
			"status", wrapped.Status(),
			"duration_ms", time.Since(start).Milliseconds(),
		)
	})
}

func (s *server) recoverPanics(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		defer func() {
			cause := recover()
			if cause == nil {
				return
			}
			if cause == http.ErrAbortHandler { //nolint:errorlint // a panic value, compared as net/http does
				panic(cause)
			}
			s.Logger.ErrorContext(r.Context(), "Panic",
				"request_id", middleware.GetReqID(r.Context()),
				"panic", fmt.Sprint(cause),
				"stack", string(debug.Stack()),
			)
			writeProblem(w, http.StatusInternalServerError, codeInternalError)
		}()
		next.ServeHTTP(w, r)
	})
}
