import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Field } from './field';
import { Input } from './input';
import { MetricCard } from './metric-card';
import { Activity } from 'lucide-react';

describe('Field', () => {
  it('wires label, aria-invalid and error description', () => {
    render(
      <Field id="email" label="Email" error="Enter a valid email">
        <Input />
      </Field>,
    );
    const input = screen.getByLabelText('Email');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAttribute('aria-describedby', 'email-error');
    expect(screen.getByRole('alert')).toHaveTextContent('Enter a valid email');
  });
});

describe('MetricCard', () => {
  it('renders an em dash instead of inventing a value when data is missing', () => {
    render(<MetricCard label="Task success" value={null} icon={Activity} emptyHint="No evaluation runs yet" />);
    expect(screen.getByText('—')).toBeInTheDocument();
    expect(screen.getByText('No evaluation runs yet')).toBeInTheDocument();
  });

  it('renders real values', () => {
    render(<MetricCard label="Runs" value={42} icon={Activity} />);
    expect(screen.getByText('42')).toBeInTheDocument();
  });
});
