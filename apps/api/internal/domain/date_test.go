package domain

import (
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestDateOfUsesTheGivenZone(t *testing.T) {
	saoPaulo, err := time.LoadLocation("America/Sao_Paulo")
	require.NoError(t, err)
	instant := time.Date(2026, 12, 30, 2, 0, 0, 0, time.UTC) // 23:00 of the previous day in São Paulo

	day := DateOf(instant, saoPaulo)

	assert.Equal(t, Date{2026, time.December, 29}, day)
	assert.Equal(t, "2026-12-29T00:00:00-03:00", day.Start(saoPaulo).Format(time.RFC3339))
}

func TestDateArithmetic(t *testing.T) {
	assert.Equal(t, Date{2027, time.January, 1}, Date{2026, time.December, 31}.AddDays(1))
	assert.Equal(t, Date{2026, time.November, 30}, Date{2026, time.December, 1}.AddDays(-1))
	assert.True(t, Date{2026, time.December, 1}.Before(Date{2026, time.December, 2}))
	assert.True(t, Date{2026, time.November, 30}.Before(Date{2026, time.December, 1}))
	assert.False(t, Date{2026, time.December, 1}.Before(Date{2026, time.December, 1}))
	assert.Equal(t, "2026-02-03", Date{2026, time.February, 3}.String())
}

func TestParsePeriodDate(t *testing.T) {
	today := Date{2026, time.December, 29}
	valid := []struct {
		period Period
		raw    string
		want   Date
	}{
		{PeriodDay, "2026-12-29", Date{2026, time.December, 29}},
		{PeriodDay, "", Date{2026, time.December, 29}},
		{PeriodMonth, "2026-12", Date{2026, time.December, 1}},
		{PeriodMonth, "", Date{2026, time.December, 1}},
		{PeriodYear, "2025", Date{2025, time.January, 1}},
		{PeriodYear, "", Date{2026, time.January, 1}},
		{PeriodTotal, "", Date{2026, time.January, 1}},
	}
	for _, tc := range valid {
		t.Run(string(tc.period)+"/"+tc.raw, func(t *testing.T) {
			got, err := ParsePeriodDate(tc.period, tc.raw, today)

			require.NoError(t, err)
			assert.Equal(t, tc.want, got)
		})
	}

	invalid := []struct {
		period Period
		raw    string
	}{
		{PeriodMonth, "2026-12-01"},
		{PeriodMonth, "2027-01"},
		{PeriodDay, "2026-12-30"},
		{PeriodDay, "2026-02-30"},
		{PeriodYear, "2027"},
		{PeriodTotal, "2026"},
		{Period("week"), ""},
	}
	for _, tc := range invalid {
		t.Run("invalid "+string(tc.period)+"/"+tc.raw, func(t *testing.T) {
			_, err := ParsePeriodDate(tc.period, tc.raw, today)

			require.ErrorIs(t, err, ErrInvalidPeriod)
		})
	}
}
