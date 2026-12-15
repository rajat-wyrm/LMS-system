import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AdminLogin from './AdminLogin';
import { apiRequest } from '../../utils/api';

const mockNavigate = vi.fn();

vi.mock('react-router-dom', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

vi.mock('../../utils/api', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    apiRequest: vi.fn(),
  };
});

describe('AdminLogin', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });

  it('renders email input, password input, and submit button without demo credentials', () => {
    render(<AdminLogin />);

    expect(screen.getByPlaceholderText('Admin Email')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Password')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /sign in/i })).toBeInTheDocument();

    expect(screen.queryByText(/admin\.amit@lms\.com/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/password123/i)).not.toBeInTheDocument();
  });

  it('submits user credentials, stores admin auth, and navigates on valid admin login', async () => {
    const user = userEvent.setup();
    const adminUser = {
      id: 'admin-1',
      name: 'Authorized Admin',
      email: 'admin@example.org',
      role: 'admin',
    };

    apiRequest.mockResolvedValueOnce({
      success: true,
      token: 'jwt-admin-token',
      user: adminUser,
    });

    render(<AdminLogin />);

    await user.type(screen.getByPlaceholderText('Admin Email'), 'admin@example.org');
    await user.type(screen.getByPlaceholderText('Password'), 'SecurePass!42');
    await user.click(screen.getByRole('button', { name: /sign in/i }));

    await waitFor(() => {
      expect(apiRequest).toHaveBeenCalledWith('/v1/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          email: 'admin@example.org',
          password: 'SecurePass!42',
        }),
      });
    });

    expect(localStorage.getItem('admin_token')).toBe('jwt-admin-token');
    expect(localStorage.getItem('role')).toBe('admin');
    expect(JSON.parse(localStorage.getItem('admin_user'))).toEqual(adminUser);
    expect(mockNavigate).toHaveBeenCalledWith('/dashboard/admin/users');
  });

  it('rejects non-administrator accounts without storing auth or navigating', async () => {
    const user = userEvent.setup();

    apiRequest.mockResolvedValueOnce({
      success: true,
      token: 'jwt-user-token',
      user: {
        id: 'user-1',
        name: 'Standard User',
        email: 'learner@example.org',
        role: 'user',
      },
    });

    render(<AdminLogin />);

    await user.type(screen.getByPlaceholderText('Admin Email'), 'learner@example.org');
    await user.type(screen.getByPlaceholderText('Password'), 'LearnerPass!42');
    await user.click(screen.getByRole('button', { name: /sign in/i }));

    expect(
      await screen.findByText('This account is not authorized for the admin dashboard.')
    ).toBeInTheDocument();

    expect(localStorage.getItem('admin_token')).toBeNull();
    expect(localStorage.getItem('role')).toBeNull();
    expect(localStorage.getItem('admin_user')).toBeNull();
    expect(mockNavigate).not.toHaveBeenCalled();
  });
});
