// app/(public)/not-found/page.tsx
import type { Metadata } from 'next';
import React from 'react';
import NotFound from '@/shared/ui/NotFound';

export const metadata: Metadata = {
    title: 'Page Not Found',
    description: "The page you're looking for doesn't exist or has been moved.",
};

export default function PublicNotFoundPage() {
    return (
        <NotFound message="Oops! The page you're looking for doesn't exist or has been moved." />
    );
}
