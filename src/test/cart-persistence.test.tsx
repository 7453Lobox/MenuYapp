import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { CartProvider, useCart } from '@/lib/cart';

function Probe() {
  const cart = useCart();
  return <><button onClick={() => cart.add({itemId:'arroces-costeno',name:'Costeño',basePrice:48000,qty:1,options:[{g:'tam',id:'gr',group:'Tamaño',name:'Grande',price:48000,size:true}]})}>add</button><output data-testid="total">{cart.total}</output><output data-testid="count">{cart.count}</output></>;
}
afterEach(() => { cleanup(); localStorage.clear(); });
it('restaura el plato y su tamaño tras volver a montar el carrito', async () => {
  localStorage.clear();
  const first = render(<CartProvider><Probe /></CartProvider>);
  fireEvent.click(screen.getByRole('button', {name:'add'}));
  await waitFor(() => expect(JSON.parse(localStorage.getItem('my:app:cart') ?? '[]')[0]?.options[0]?.name).toBe('Grande'));
  first.unmount();
  render(<CartProvider><Probe /></CartProvider>);
  await waitFor(() => expect(screen.getByTestId('total').textContent).toBe('48000'));
  expect(screen.getByTestId('count').textContent).toBe('1');
});