import React, { useState } from 'react';
import { LifeBuoy, ShieldCheck, UserCheck } from 'lucide-react';
import { api } from '../lib/api.js';
import { Alert, Button, Card } from './ui.jsx';

export function AuthView({ onAuth, onBack }) {
  const [mode, setMode] = useState('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data =
        mode === 'login'
          ? await api.login({ email, password })
          : await api.register({ name, email, password });
      onAuth(data.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  function fillDemo(demoEmail, demoPassword) {
    setMode('login');
    setEmail(demoEmail);
    setPassword(demoPassword);
    setError('');
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#191919] p-4 text-[#e6e6e6]">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="mb-4 text-xs text-[#9b9b9b] hover:text-white"
            >
              ← Back to Home
            </button>
          )}
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[#2383e2] text-white">
            <LifeBuoy className="h-6 w-6" />
          </div>
          <h1 className="mt-3 text-2xl font-bold tracking-tight text-white">SupportDesk AI</h1>
          <p className="mt-1 text-sm text-[#9b9b9b]">
            AI-Powered Customer Support Ticketing Platform
          </p>
        </div>

        <Card className="p-6">
          <div className="mb-5 flex rounded-lg bg-[#262626] p-1 text-sm font-medium">
            <button
              type="button"
              onClick={() => { setMode('login'); setError(''); }}
              className={`flex-1 rounded-md py-1.5 transition ${
                mode === 'login' ? 'bg-[#333333] text-white' : 'text-[#9b9b9b]'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => { setMode('register'); setError(''); }}
              className={`flex-1 rounded-md py-1.5 transition ${
                mode === 'register' ? 'bg-[#333333] text-white' : 'text-[#9b9b9b]'
              }`}
            >
              Customer Sign Up
            </button>
          </div>

          {error && (
            <div className="mb-4">
              <Alert type="error" onDismiss={() => setError('')}>
                {error}
              </Alert>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <div>
                <label htmlFor="name" className="block text-xs font-medium text-[#b4b4b4]">
                  Full Name
                </label>
                <input
                  id="name"
                  type="text"
                  required
                  minLength={2}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="mt-1 w-full rounded-md border border-[#383838] bg-[#262626] px-3 py-2 text-sm text-white placeholder-[#7a7a7a] focus:border-[#2383e2] focus:outline-none"
                  placeholder="Alex Rivera"
                />
              </div>
            )}

            <div>
              <label htmlFor="email" className="block text-xs font-medium text-[#b4b4b4]">
                Email
              </label>
              <input
                id="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1 w-full rounded-md border border-[#383838] bg-[#262626] px-3 py-2 text-sm text-white placeholder-[#7a7a7a] focus:border-[#2383e2] focus:outline-none"
                placeholder="you@example.com"
              />
            </div>

            <div>
              <label htmlFor="password" className="block text-xs font-medium text-[#b4b4b4]">
                Password
              </label>
              <input
                id="password"
                type="password"
                required
                minLength={mode === 'register' ? 8 : 1}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1 w-full rounded-md border border-[#383838] bg-[#262626] px-3 py-2 text-sm text-white placeholder-[#7a7a7a] focus:border-[#2383e2] focus:outline-none"
                placeholder={mode === 'register' ? 'At least 8 characters' : '••••••••'}
              />
            </div>

            <Button type="submit" disabled={loading} className="w-full">
              {loading ? 'Please wait...' : mode === 'login' ? 'Sign In' : 'Create Customer Account'}
            </Button>
          </form>
        </Card>

        <Card className="p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-[#8a8a8a]">
            Quick Demo Accounts (Synthetic Data)
          </p>
          <div className="mt-2.5 grid grid-cols-2 gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => fillDemo('customer@example.com', 'Customer123!')}
            >
              <UserCheck className="h-3.5 w-3.5 text-[#6cb4ee]" />
              Customer Demo
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => fillDemo('agent@example.com', 'Agent123!')}
            >
              <ShieldCheck className="h-3.5 w-3.5 text-[#52c78a]" />
              Agent Demo
            </Button>
          </div>
        </Card>
      </div>
    </div>
  );
}
