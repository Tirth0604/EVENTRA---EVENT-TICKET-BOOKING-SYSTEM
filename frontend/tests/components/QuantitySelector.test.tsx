import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QuantitySelector } from '@/components/bookings/QuantitySelector';

function Harness({ max, initial = 1 }: { max: number; initial?: number }) {
  const [n, setN] = useState(initial);
  return (
    <>
      <QuantitySelector value={n} max={max} onChange={setN} />
      <output data-testid="value">{n}</output>
    </>
  );
}

describe('QuantitySelector', () => {
  it('cannot go below one ticket', async () => {
    render(<Harness max={5} />);
    expect(screen.getByRole('button', { name: 'Remove one ticket' })).toBeDisabled();
  });

  it('steps up to the maximum and then disables add', async () => {
    const user = userEvent.setup();
    render(<Harness max={3} />);
    const add = screen.getByRole('button', { name: 'Add one ticket' });
    await user.click(add);
    await user.click(add);
    expect(screen.getByTestId('value')).toHaveTextContent('3');
    expect(add).toBeDisabled();
  });

  it('clamps typed values to the allowed range', () => {
    render(<Harness max={4} initial={2} />);
    const input = screen.getByLabelText('Tickets');
    fireEvent.change(input, { target: { value: '99' } });
    expect(screen.getByTestId('value')).toHaveTextContent('4');
    fireEvent.change(input, { target: { value: '-3' } });
    expect(screen.getByTestId('value')).toHaveTextContent('1');
    fireEvent.change(input, { target: { value: '2.7' } });
    expect(screen.getByTestId('value')).toHaveTextContent('2');
  });
});
