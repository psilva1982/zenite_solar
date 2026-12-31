package usecase

import (
	"context"
	"fmt"

	"github.com/psilva1982/zenite_solar/apps/api/internal/domain"
)

const stateSnapshot = "plant_state"

// PlantReader reads the latest measurement of the plant. The other readers use it to know
// whether there is something new to fetch.
type PlantReader struct {
	connector *Connector
	gateway   SolarmanGateway
	settings  SettingsStore
	snapshots SnapshotStore
	refresher *Refresher
	clock     Clock
}

func NewPlantReader(
	connector *Connector, gateway SolarmanGateway, settings SettingsStore, snapshots SnapshotStore,
	refresher *Refresher, clock Clock,
) *PlantReader {
	return &PlantReader{
		connector: connector, gateway: gateway, settings: settings, snapshots: snapshots,
		refresher: refresher, clock: clock,
	}
}

func (p *PlantReader) State(ctx context.Context) (domain.Reading[domain.PlantState], error) {
	connection, err := p.connector.Current(ctx)
	if err != nil {
		return domain.Reading[domain.PlantState]{}, err
	}
	settings, err := p.settings.Get(ctx)
	if err != nil {
		return domain.Reading[domain.PlantState]{}, err
	}
	now := p.clock()
	ttl := settings.RefreshInterval
	if isNight(now, connection.Plant.Location()) {
		ttl = nightStateTTL
	}
	return Load(ctx, p.refresher, LoadSpec[domain.PlantState]{
		Key: stateSnapshot,
		Read: func(ctx context.Context) (*domain.Reading[domain.PlantState], error) {
			return readSnapshot[domain.PlantState](ctx, p.snapshots, stateSnapshot, "")
		},
		Due: func(stored domain.Reading[domain.PlantState]) bool {
			return now.Sub(stored.Freshness.FetchedAt) >= ttl
		},
		Fetch: func(ctx context.Context) (domain.Reading[domain.PlantState], error) {
			states, err := p.gateway.ListPlants(ctx, connection.Token)
			if err != nil {
				return domain.Reading[domain.PlantState]{}, err
			}
			for _, state := range states {
				if state.Plant.SolarmanID == connection.Plant.SolarmanID {
					return domain.Reading[domain.PlantState]{
						Value: state, Freshness: domain.Freshness{MeasuredAt: state.MeasuredAt},
					}, nil
				}
			}
			return domain.Reading[domain.PlantState]{}, fmt.Errorf("%w: the plant is not in the list", domain.ErrSolarmanUnavailable)
		},
		Write: func(ctx context.Context, r domain.Reading[domain.PlantState]) error {
			return p.snapshots.Save(ctx, stateSnapshot, "", r.Value, r.Freshness)
		},
	})
}

// freshState is State without old data: it returns the failure that made the state stale.
func (p *PlantReader) freshState(ctx context.Context) (domain.Reading[domain.PlantState], error) {
	state, err := p.State(ctx)
	if err == nil && state.Freshness.Stale {
		err = staleError(state.Freshness.StaleReason)
	}
	return state, err
}

// readSnapshot returns nil when there is no snapshot.
func readSnapshot[T any](ctx context.Context, snapshots SnapshotStore, kind, period string) (*domain.Reading[T], error) {
	var value T
	freshness, err := snapshots.Get(ctx, kind, period, &value)
	if err != nil || freshness == nil {
		return nil, err
	}
	return &domain.Reading[T]{Value: value, Freshness: *freshness}, nil
}
