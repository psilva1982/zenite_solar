package domain

// InverterReading holds the electrical measurements. A nil value was not reported.
type InverterReading struct {
	State        DeviceState
	SerialNumber string
	Strings      []StringReading
	AC           ACReading
	TemperatureC *float64
	ProducedKWh  *float64 // counter of everything the inverter ever produced
}

// StringReading is a direct current input of the inverter.
type StringReading struct {
	Name    string
	Voltage *float64
	Current *float64
	PowerKW *float64
}

type ACReading struct {
	Voltage     *float64
	Current     *float64
	PowerKW     *float64
	FrequencyHz *float64
}
