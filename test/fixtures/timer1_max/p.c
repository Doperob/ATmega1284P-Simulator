#include <avr/io.h>
#include <avr/interrupt.h>

ISR(TIMER1_OVF_vect)
{
    PORTD ^= (1 << PD0);
    TIMSK1 = 0;
}

int main(void)
{
    DDRD |= (1 << PD0);
    TCNT1 = 65535;
    TIMSK1 = (1 << TOIE1);
    TCCR1B = (1 << CS10);
    sei();

    while (1) {}
}
