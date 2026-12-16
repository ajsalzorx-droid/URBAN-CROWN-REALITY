'use client';
import { createContext, use, type ReactNode } from 'react';

export type User = { name: string; email: string } | null;
const UserContext = createContext<User>(null);
export const UserProvider = ({ user, children }: { user: User; children: ReactNode }) => <UserContext value={user}>{children}</UserContext>;
export const useUser = () => use(UserContext);
