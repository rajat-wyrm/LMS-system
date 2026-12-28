import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import Reviews from './Reviews';

describe('Reviews: Date Range popup', () => {
  it('has a labelled Close button that closes the popup', async () => {
    render(<Reviews />);

    // open the popup
    fireEvent.click(screen.getByRole('button', { name: 'Last 30 Days' }));

    // find the X button by its label, then click it
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));

    // the popup should disappear
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Apply Range' })).not.toBeInTheDocument()
    );
  });
});