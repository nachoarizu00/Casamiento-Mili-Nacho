const num = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 0 });

// Los montos viven como números; acá se les da formato.
export const fmtUSD = (n) => `USD ${num.format(n)}`;
export const fmtARS = (n) => `$ ${num.format(n)}`;
export const fmtMoneda = (usd, moneda, tc) => (moneda === 'ARS' ? fmtARS(Math.round(usd * tc)) : fmtUSD(usd));
