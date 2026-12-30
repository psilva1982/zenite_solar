package usecase

import (
	"fmt"
	"math"
	"strconv"
	"strings"
	"time"

	"github.com/psilva1982/zenite_solar/apps/api/internal/domain"
)

type noticeText struct{ title, body string }

type dailyFigures struct {
	energy, average *float64   // average is nil when there is no comparison
	stoppedAt       *time.Time // last measurement, when the collector stopped today
}

type monthlyFigures struct {
	month           domain.Date
	energy, average *float64
	years           []int // the ones in the average, in order
	missingDays     int
	stoppedAt       *time.Time
}

const (
	collectorStoppedBody = "O coletor parou de enviar dados. Confira o Wi-Fi de casa."
	clockLayout          = "15:04"
	dayLayout            = "02/01"
)

var monthNames = map[time.Month]struct{ one, many string }{
	time.January:   {"janeiro", "janeiros"},
	time.February:  {"fevereiro", "fevereiros"},
	time.March:     {"março", "marços"},
	time.April:     {"abril", "abris"},
	time.May:       {"maio", "maios"},
	time.June:      {"junho", "junhos"},
	time.July:      {"julho", "julhos"},
	time.August:    {"agosto", "agostos"},
	time.September: {"setembro", "setembros"},
	time.October:   {"outubro", "outubros"},
	time.November:  {"novembro", "novembros"},
	time.December:  {"dezembro", "dezembros"},
}

// dailyText needs the energy of the day: without it, the notice is silentCollectorText or unreadText.
func dailyText(f dailyFigures, loc *time.Location) noticeText {
	if f.stoppedAt != nil {
		title := fmt.Sprintf("Hoje, até %s: %s", f.stoppedAt.In(loc).Format(clockLayout), energyText(*f.energy))
		return noticeText{title: title, body: collectorStoppedBody}
	}
	return noticeText{
		title: "Hoje: " + energyText(*f.energy),
		body:  comparisonText(*f.energy, f.average, "à média dos últimos 30 dias", "da média dos últimos 30 dias"),
	}
}

// monthlyText needs the energy of the month, like dailyText.
func monthlyText(f monthlyFigures, loc *time.Location) noticeText {
	name := monthNames[f.month.Month].one
	title := strings.ToUpper(name[:1]) + name[1:]
	energy := energyText(*f.energy)
	switch {
	case f.stoppedAt != nil:
		return noticeText{
			title: fmt.Sprintf("%s, até %s: %s", title, dayAndClock(*f.stoppedAt, loc), energy),
			body:  collectorStoppedBody,
		}
	case f.missingDays > 0:
		days := "dias"
		if f.missingDays == 1 {
			days = "dia"
		}
		body := fmt.Sprintf("%d %s sem dados ou sem produção, por isso não há comparação.", f.missingDays, days)
		return noticeText{title: title + ": " + energy, body: body}
	}
	return noticeText{title: title + ": " + energy, body: monthlyComparisonText(f)}
}

func silentCollectorText(title string, measuredAt *time.Time, loc *time.Location) noticeText {
	since := ""
	if measuredAt != nil {
		since = " desde " + dayAndClock(*measuredAt, loc)
	}
	return noticeText{title: title, body: "O coletor não envia dados" + since + ". Confira o Wi-Fi de casa."}
}

func unreadText(title string) noticeText {
	return noticeText{title: title, body: "Não consegui ler os dados da Solarman. Veja mais tarde no app."}
}

func missingDailyTitle() string { return "Sem a produção de hoje" }

func missingMonthlyTitle(month domain.Date) string {
	return "Sem o resumo de " + monthNames[month.Month].one
}

func accessText() noticeText {
	return noticeText{title: "Entre de novo no Zênite", body: "Seu acesso venceu e os avisos estão parados."}
}

func monthlyComparisonText(f monthlyFigures) string {
	if f.average == nil {
		return ""
	}
	names := monthNames[f.month.Month]
	if len(f.years) == 1 {
		month := fmt.Sprintf("%s de %d", names.one, f.years[0])
		return comparisonText(*f.energy, f.average, "a "+month, "de "+month)
	}
	months := names.many + " de " + yearsText(f.years)
	return comparisonText(*f.energy, f.average, "à média dos "+months, "da média dos "+months)
}

// comparisonText takes the reference as it follows "Igual" and as it follows "acima" or "abaixo".
// It is empty when there is no average.
func comparisonText(energy float64, average *float64, equalTo, awayFrom string) string {
	ratio := domain.ChangeRatio(&energy, average)
	if ratio == nil {
		return ""
	}
	percent := math.Round(*ratio * 100)
	if percent == 0 {
		return "Igual " + equalTo
	}
	direction := "acima"
	if percent < 0 {
		direction = "abaixo"
	}
	return fmt.Sprintf("%s%% %s %s (%s)", numberText(math.Abs(percent), 0), direction, awayFrom, energyText(*average))
}

// yearsText writes three or more years in a row as a range, and the others as a list.
func yearsText(years []int) string {
	texts := make([]string, len(years))
	inARow := true
	for i, year := range years {
		texts[i] = strconv.Itoa(year)
		inARow = inARow && year == years[0]+i
	}
	last := len(texts) - 1
	if inARow && len(texts) >= 3 {
		return texts[0] + " a " + texts[last]
	}
	return strings.Join(texts[:last], ", ") + " e " + texts[last]
}

func dayAndClock(t time.Time, loc *time.Location) string {
	local := t.In(loc)
	return local.Format(dayLayout) + " às " + local.Format(clockLayout)
}

// energyText follows formatEnergy of the app: one decimal below 100 kWh, none above, and MWh
// from 10,000 kWh. The rounded number decides.
func energyText(kwh float64) string {
	switch {
	case math.Round(kwh) >= 10_000:
		return numberText(kwh/1000, 1) + " MWh"
	case math.Round(kwh*10) >= 1000:
		return numberText(kwh, 0) + " kWh"
	default:
		return numberText(kwh, 1) + " kWh"
	}
}

// numberText writes a non-negative number in pt-BR. Like Intl.NumberFormat in the app, it rounds
// halves up on the shortest decimal form of the number, not on its binary value.
func numberText(value float64, decimals int) string {
	whole, fraction, _ := strings.Cut(strconv.FormatFloat(value, 'f', -1, 64), ".")
	fraction += strings.Repeat("0", decimals+1)
	units, _ := strconv.ParseInt(whole+fraction[:decimals], 10, 64) // digits only
	if fraction[decimals] >= '5' {
		units++
	}
	digits := fmt.Sprintf("%0*d", decimals+1, units)
	whole, fraction = digits[:len(digits)-decimals], digits[len(digits)-decimals:]
	for i := len(whole) - 3; i > 0; i -= 3 {
		whole = whole[:i] + "." + whole[i:]
	}
	if decimals > 0 {
		return whole + "," + fraction
	}
	return whole
}
