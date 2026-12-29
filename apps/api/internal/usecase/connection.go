package usecase

import (
	"context"

	"github.com/psilva1982/zenite_solar/apps/api/internal/domain"
)

// Connection is what a request to Solarman needs.
type Connection struct {
	Token          string
	Plant          domain.Plant
	InverterSerial string // empty when the plant has no inverter
}

type Connector struct {
	accounts AccountStore
	plants   PlantStore
	clock    Clock
}

func NewConnector(accounts AccountStore, plants PlantStore, clock Clock) *Connector {
	return &Connector{accounts: accounts, plants: plants, clock: clock}
}

// Current returns domain.ErrSessionExpired when the user has to log in again.
func (c *Connector) Current(ctx context.Context) (Connection, error) {
	_, token, found, err := c.accounts.Get(ctx)
	if err != nil {
		return Connection{}, err
	}
	if !found || !c.clock().Before(token.ExpiresAt) {
		return Connection{}, domain.ErrSessionExpired
	}
	plant, devices, found, err := c.plants.Get(ctx)
	if err != nil {
		return Connection{}, err
	}
	if !found {
		return Connection{}, domain.ErrSessionExpired // the login stores the plant
	}
	connection := Connection{Token: token.AccessToken, Plant: plant}
	for _, device := range devices {
		if device.Type == domain.DeviceInverter {
			connection.InverterSerial = device.SerialNumber
			break
		}
	}
	return connection, nil
}
