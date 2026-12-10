import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs));

export const inr = (n?: number | string | null) => `₹${Number(n || 0).toLocaleString('en-IN')}`;
export const num = (n?: number | string | null) => Number(n || 0).toLocaleString('en-IN');
export const initials = (name = '') => name.split(' ').filter(Boolean).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
