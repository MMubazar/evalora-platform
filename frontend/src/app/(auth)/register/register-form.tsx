'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Field } from '@/components/ui/field';
import { PasswordMeter } from '@/components/ui/password-meter';
import { api } from '@/lib/api';
import { useAuthStore } from '@/lib/auth-store';
import { nameSchema, passwordSchema } from '@/lib/validation';
import type { AuthResponse } from '@/lib/types';

const schema = z
  .object({
    name: nameSchema,
    email: z.string().trim().min(1, 'Email is required').email('Enter a valid email').max(254),
    workspaceName: z
      .string()
      .trim()
      .max(80, 'Too long')
      .refine((v) => v === '' || v.length >= 2, 'At least 2 characters')
      .refine((v) => !/[<>]/.test(v), 'Contains invalid characters'),
    password: passwordSchema,
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { path: ['confirm'], message: 'Passwords do not match' });
type Values = z.infer<typeof schema>;

export function RegisterForm() {
  const router = useRouter();
  const setSession = useAuthStore((s) => s.setSession);
  const [formError, setFormError] = useState<string>();
  const {
    register,
    handleSubmit,
    control,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { workspaceName: '' } });
  const password = useWatch({ control, name: 'password' });

  const onSubmit = async ({ confirm: _confirm, workspaceName, ...values }: Values) => {
    setFormError(undefined);
    try {
      const res = await api<AuthResponse>('/auth/register', {
        method: 'POST',
        auth: false,
        body: { ...values, ...(workspaceName ? { workspaceName } : {}) },
      });
      setSession(res.accessToken, res.user);
      router.replace('/dashboard');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Registration failed');
    }
  };

  return (
    <div>
      <h1 className="text-xl font-semibold tracking-tight">Create your account</h1>
      <p className="mt-1 text-sm text-muted">Start measuring how reliably your agents actually behave.</p>
      <form method="post" onSubmit={handleSubmit(onSubmit)} className="mt-8 space-y-4" noValidate>
        <Field id="name" label="Full name" error={errors.name?.message}>
          <Input autoComplete="name" placeholder="Ada Lovelace" {...register('name')} />
        </Field>
        <Field id="email" label="Work email" error={errors.email?.message}>
          <Input type="email" autoComplete="email" placeholder="ada@company.com" {...register('email')} />
        </Field>
        <Field id="workspaceName" label="Workspace name" error={errors.workspaceName?.message} hint="Optional — you can rename it later.">
          <Input placeholder="Acme AI" {...register('workspaceName')} />
        </Field>
        <div className="space-y-2">
          <Field id="password" label="Password" error={errors.password?.message} hint="At least 12 characters. A passphrase works well.">
            <Input type="password" autoComplete="new-password" {...register('password')} />
          </Field>
          <PasswordMeter value={password ?? ''} />
        </div>
        <Field id="confirm" label="Confirm password" error={errors.confirm?.message}>
          <Input type="password" autoComplete="new-password" {...register('confirm')} />
        </Field>
        {formError && (
          <p role="alert" className="rounded-lg border border-danger/25 bg-danger/10 px-3 py-2 text-[13px] text-danger">
            {formError}
          </p>
        )}
        <Button type="submit" className="w-full" size="lg" loading={isSubmitting}>
          Create account
        </Button>
      </form>
      <p className="mt-6 text-center text-[13px] text-muted">
        Already have an account?{' '}
        <Link href="/login" className="font-medium text-primary hover:underline">
          Sign in
        </Link>
      </p>
    </div>
  );
}
