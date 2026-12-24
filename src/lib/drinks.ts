/** Drinks and desserts are recognised by the name of their category: they are suggested with the order. */
export const isDrinks = (c: { id: string; name: string }) => /bebida|jugo|caf[eé]|vino|c[oó]ctel|cerveza|cava|refresco|malteada|drink|postre|dessert|dulce/i.test(`${c.id} ${c.name}`);
