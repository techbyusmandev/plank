'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from './api';

export function useUser() {
  const router = useRouter();
  const [user, setUser] = useState(null);
  useEffect(() => {
    api('/auth/me').then(setUser).catch(() => router.replace('/login'));
  }, [router]);
  return user;
}
