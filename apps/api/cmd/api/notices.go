package main

import (
	"context"
	"fmt"
	"log/slog"
	"runtime"
	"runtime/debug"
	"time"
)

const (
	noticeInterval = time.Minute
	passTimeout    = 2 * time.Minute
)

// startNotices repeats the pass in the background until ctx ends. The function that it returns waits for the running
// pass, and cancels it when the limit ends first. Even so, a fetch from Solarman that the pass began may outlive it, and
// then fail to store the answer, because the database is already closed.
func startNotices(
	ctx context.Context, pass func(context.Context) error, logger *slog.Logger,
) (wait func(limit context.Context)) {
	abandoned, abandon := context.WithCancel(context.WithoutCancel(ctx))
	done := make(chan struct{})
	go func() {
		defer close(done)
		repeat(ctx, noticeInterval, func(ctx context.Context) error {
			ctx, cancel := context.WithCancel(ctx)
			defer cancel()
			defer context.AfterFunc(abandoned, cancel)()
			return pass(ctx)
		}, logger)
	}()
	return func(limit context.Context) {
		defer abandon()
		select {
		case <-done:
		case <-limit.Done():
			abandon()
			<-done
		}
	}
}

// repeat runs the pass now and then at each interval, until ctx ends. A pass that began is allowed to finish: canceled
// between the answer of the push service and the record in the database, it would send the notice again after a restart.
func repeat(ctx context.Context, every time.Duration, pass func(context.Context) error, logger *slog.Logger) {
	ticker := time.NewTicker(every)
	defer ticker.Stop()
	for ctx.Err() == nil {
		runPass(context.WithoutCancel(ctx), pass, logger)
		select {
		case <-ticker.C:
		case <-ctx.Done():
		}
	}
}

// runPass only logs a failure, because the next pass may go well.
func runPass(ctx context.Context, pass func(context.Context) error, logger *slog.Logger) {
	ctx, cancel := context.WithTimeout(ctx, passTimeout)
	defer cancel()
	defer func() {
		if cause := recover(); cause != nil {
			logger.ErrorContext(ctx, "Panic while looking for notices",
				"panic", describePanic(cause), "stack", string(debug.Stack()))
		}
	}()
	if err := pass(ctx); err != nil {
		logger.ErrorContext(ctx, "Looking for notices failed", "error", err)
	}
}

// describePanic quotes only the panics of the runtime, which have numbers and types. Any other value may carry a push
// token, so its type and the stack have to be enough.
func describePanic(cause any) string {
	if failure, ok := cause.(runtime.Error); ok {
		return failure.Error()
	}
	return fmt.Sprintf("%T", cause)
}
