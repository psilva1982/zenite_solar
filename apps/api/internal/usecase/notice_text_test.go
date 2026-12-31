package usecase

import (
	"testing"
	"time"

	"github.com/stretchr/testify/assert"

	"github.com/psilva1982/zenite_solar/apps/api/internal/domain"
)

func TestNoticeTexts(t *testing.T) {
	january := domain.Date{Year: 2027, Month: time.January, Day: 1}
	noon := time.Date(2026, time.December, 29, 12, 10, 0, 0, saoPaulo)
	lastOfJanuary := time.Date(2027, time.January, 31, 12, 10, 0, 0, saoPaulo)

	day := func(energy float64, average *float64) noticeText {
		return dailyText(dailyFigures{energy: &energy, average: average}, saoPaulo)
	}
	month := func(energy float64, average *float64, years ...int) noticeText {
		return monthlyText(monthlyFigures{month: january, energy: &energy, average: average, years: years}, saoPaulo)
	}
	incomplete := func(missingDays int, stoppedAt *time.Time) noticeText {
		return monthlyText(monthlyFigures{
			month: january, energy: ptr(350.0), average: ptr(351.0), years: []int{2026},
			missingDays: missingDays, stoppedAt: stoppedAt,
		}, saoPaulo)
	}
	const checkWifi = "O coletor parou de enviar dados. Confira o Wi-Fi de casa."

	for name, c := range map[string]struct {
		got         noticeText
		title, body string
	}{
		"day above": {
			day(9.4, ptr(8.4)), "Hoje: 9,4 kWh", "12% acima da média dos últimos 30 dias (8,4 kWh)",
		},
		"day below": {
			day(7.6, ptr(8.7)), "Hoje: 7,6 kWh", "13% abaixo da média dos últimos 30 dias (8,7 kWh)",
		},
		"day equal": {day(8.4, ptr(8.42)), "Hoje: 8,4 kWh", "Igual à média dos últimos 30 dias"},
		"day without production": {
			day(0, ptr(8.4)), "Hoje: 0,0 kWh", "100% abaixo da média dos últimos 30 dias (8,4 kWh)",
		},
		"day without average": {day(9.4, nil), "Hoje: 9,4 kWh", ""},
		"day stopped": {
			dailyText(dailyFigures{energy: ptr(4.1), average: ptr(8.4), stoppedAt: &noon}, saoPaulo),
			"Hoje, até 12:10: 4,1 kWh", checkWifi,
		},
		"day stopped, time in the zone of the plant": {
			dailyText(dailyFigures{energy: ptr(4.1), stoppedAt: ptr(noon.UTC())}, saoPaulo),
			"Hoje, até 12:10: 4,1 kWh", checkWifi,
		},
		"silent collector": {
			silentCollectorText(missingDailyTitle(), ptr(noon.UTC()), saoPaulo), "Sem a produção de hoje",
			"O coletor não envia dados desde 29/12 às 12:10. Confira o Wi-Fi de casa.",
		},
		"collector without measurements": {
			silentCollectorText(missingDailyTitle(), nil, saoPaulo), "Sem a produção de hoje",
			"O coletor não envia dados. Confira o Wi-Fi de casa.",
		},
		"unread day": {
			unreadText(missingDailyTitle()), "Sem a produção de hoje",
			"Não consegui ler os dados da Solarman. Veja mais tarde no app.",
		},
		"unread month": {
			unreadText(missingMonthlyTitle(january)), "Sem o resumo de janeiro",
			"Não consegui ler os dados da Solarman. Veja mais tarde no app.",
		},
		"month, three years in a row": {
			month(372, ptr(351.0), 2024, 2025, 2026), "Janeiro: 372 kWh",
			"6% acima da média dos janeiros de 2024 a 2026 (351 kWh)",
		},
		"month, two years": {
			month(372, ptr(351.0), 2025, 2026), "Janeiro: 372 kWh",
			"6% acima da média dos janeiros de 2025 e 2026 (351 kWh)",
		},
		"month, years with a gap": {
			month(372, ptr(351.0), 2023, 2025, 2026), "Janeiro: 372 kWh",
			"6% acima da média dos janeiros de 2023, 2025 e 2026 (351 kWh)",
		},
		"month, one year": {
			month(372, ptr(351.0), 2026), "Janeiro: 372 kWh", "6% acima de janeiro de 2026 (351 kWh)",
		},
		"month equal": {
			month(351, ptr(351.0), 2024, 2025, 2026), "Janeiro: 351 kWh",
			"Igual à média dos janeiros de 2024 a 2026",
		},
		"month equal, one year": {
			month(351, ptr(351.0), 2026), "Janeiro: 351 kWh", "Igual a janeiro de 2026",
		},
		"month without average": {month(372, nil), "Janeiro: 372 kWh", ""},
		"month stopped": {
			incomplete(1, ptr(lastOfJanuary.UTC())), "Janeiro, até 31/01 às 12:10: 350 kWh", checkWifi,
		},
		"month, two days missing": {
			incomplete(2, nil), "Janeiro: 350 kWh",
			"2 dias sem dados ou sem produção, por isso não há comparação.",
		},
		"month, one day missing": {
			incomplete(1, nil), "Janeiro: 350 kWh",
			"1 dia sem dados ou sem produção, por isso não há comparação.",
		},
		"access": {
			accessText(), "Entre de novo no Zênite", "Seu acesso venceu e os avisos estão parados.",
		},
	} {
		t.Run(name, func(t *testing.T) {
			assert.Equal(t, noticeText{title: c.title, body: c.body}, c.got)
		})
	}
}

// The limits are those of formatEnergy in packages/core/src/formats/numbers.ts.
func TestNoticeEnergyMatchesTheApp(t *testing.T) {
	for kwh, want := range map[float64]string{
		0:     "0,0 kWh",
		0.25:  "0,3 kWh",
		9.96:  "10,0 kWh",
		99.94: "99,9 kWh",
		99.96: "100 kWh",
		// Just below a half: scaling by ten would lift them onto it.
		3.3499999999999996: "3,3 kWh",
		6.949999999999999:  "6,9 kWh",
		1234.4:             "1.234 kWh",
		1234.5:             "1.235 kWh",
		9999.5:             "10,0 MWh",
		12345:              "12,3 MWh",
		1234567:            "1.234,6 MWh",
	} {
		assert.Equal(t, "Hoje: "+want, dailyText(dailyFigures{energy: &kwh}, saoPaulo).title)
	}
}

func TestNoticeMonthNames(t *testing.T) {
	plurals := []string{
		"janeiros", "fevereiros", "marços", "abris", "maios", "junhos",
		"julhos", "agostos", "setembros", "outubros", "novembros", "dezembros",
	}
	for i, plural := range plurals {
		month := domain.Date{Year: 2027, Month: time.Month(i + 1), Day: 1}
		got := monthlyText(monthlyFigures{
			month: month, energy: ptr(2.0), average: ptr(1.0), years: []int{2025, 2026},
		}, saoPaulo)
		assert.Contains(t, got.body, "média dos "+plural+" de 2025 e 2026")
	}
}
