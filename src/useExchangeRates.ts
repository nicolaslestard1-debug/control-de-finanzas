import { useEffect, useMemo, useState } from 'react';

// Cotización del dólar (Blue y MEP) y la que elija la persona a mano.
export function useExchangeRates() {
  const [rates, setRates] = useState<{ blue: number, mep: number }>({ blue: 0, mep: 0 });
  const [rateType, setRateType] = useState<'blue' | 'mep' | 'custom'>('blue');
  const [customRate, setCustomRate] = useState<string>('');
  const [isFetchingRate, setIsFetchingRate] = useState(false);

  const exchangeRate = useMemo(() => {
    if (rateType === 'custom') return Number(customRate) || 0;
    return rates[rateType] || 0;
  }, [rateType, customRate, rates]);

  useEffect(() => {
    const fetchRates = async () => {
      setIsFetchingRate(true);
      try {
        const [blueRes, mepRes] = await Promise.all([
          fetch('https://dolarapi.com/v1/dolares/blue'),
          fetch('https://dolarapi.com/v1/dolares/bolsa')
        ]);
        
        const newRates = { ...rates };
        
        if (blueRes.ok) {
          const data = await blueRes.json();
          newRates.blue = data.venta;
        }
        
        if (mepRes.ok) {
          const data = await mepRes.json();
          newRates.mep = data.venta;
        }
        
        setRates(newRates);
      } catch (error) {
        console.error("Error fetching exchange rates:", error);
      } finally {
        setIsFetchingRate(false);
      }
    };
    fetchRates();
  }, []);

  return { rates, rateType, setRateType, customRate, setCustomRate, exchangeRate, isFetchingRate };
}
