package httpapi

import (
	"net/http"
	"testing"

	"github.com/go-chi/httprate"
	"github.com/stretchr/testify/assert"
)

const visitorHeader = "CF-Connecting-IP"

func TestClientAddress(t *testing.T) {
	const ipv6 = "2001:db8:1:2:3::4"
	cases := map[string]struct{ header, received, want string }{
		"no proxy, so the header may be forged": {"", "203.0.113.7", "192.0.2.1"},
		"behind the proxy":                      {visitorHeader, "203.0.113.7", "203.0.113.7"},
		"proxy without the header":              {visitorHeader, "", "192.0.2.1"},
		"not an address":                        {visitorHeader, "not-an-ip", "192.0.2.1"},
		"IPv6 counts by network":                {visitorHeader, ipv6, httprate.CanonicalizeIP(ipv6)},
	}
	for name, c := range cases {
		t.Run(name, func(t *testing.T) {
			s := &server{Deps: Deps{ClientIPHeader: c.header}}
			r := newRequest(http.MethodPost, "/v1/sessions", "")
			r.RemoteAddr = "192.0.2.1:1000"
			if c.received != "" {
				r.Header.Set(visitorHeader, c.received)
			}

			assert.Equal(t, c.want, s.clientAddress(r))
		})
	}
}
