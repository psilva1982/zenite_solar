package httpapi

import (
	"net"
	"net/http"
	"net/netip"

	"github.com/go-chi/httprate"
)

// clientAddress identifies who makes the request. Clients can forge headers, so it only reads one when
// ClientIPHeader says that a proxy in front of the API always fills it.
func (s *server) clientAddress(r *http.Request) string {
	if s.ClientIPHeader != "" {
		if visitor := r.Header.Get(s.ClientIPHeader); isAddress(visitor) {
			return httprate.CanonicalizeIP(visitor)
		}
	}
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		host = r.RemoteAddr
	}
	return httprate.CanonicalizeIP(host)
}

func isAddress(value string) bool {
	_, err := netip.ParseAddr(value)
	return err == nil
}
