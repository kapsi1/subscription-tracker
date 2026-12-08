import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuth } from '@/components/auth-provider';
import { DemoBanner } from './demo-banner';

const push = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push }),
}));

vi.mock('@/components/auth-provider', () => ({
  useAuth: vi.fn(),
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

describe('DemoBanner', () => {
  const logout = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it('renders nothing outside of a demo session', () => {
    vi.mocked(useAuth).mockReturnValue({ isDemo: false, logout } as unknown as ReturnType<
      typeof useAuth
    >);

    const { container } = render(<DemoBanner />);

    expect(container).toBeEmptyDOMElement();
  });

  it('explains that changes are temporary and ends the demo', () => {
    vi.mocked(useAuth).mockReturnValue({ isDemo: true, logout } as unknown as ReturnType<
      typeof useAuth
    >);

    render(<DemoBanner />);

    expect(screen.getByTestId('demo-banner')).toHaveTextContent('demo.bannerText');
    fireEvent.click(screen.getByRole('button', { name: 'demo.end' }));
    expect(logout).toHaveBeenCalledTimes(1);
  });

  it('"Create account" ends the demo and opens registration', () => {
    vi.mocked(useAuth).mockReturnValue({ isDemo: true, logout } as unknown as ReturnType<
      typeof useAuth
    >);

    render(<DemoBanner />);
    fireEvent.click(screen.getByRole('button', { name: 'demo.createAccount' }));

    expect(logout).toHaveBeenCalledTimes(1);
    expect(push).toHaveBeenCalledWith('/login?mode=register');
  });
});
