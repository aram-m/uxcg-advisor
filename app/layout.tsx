import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'UXCG Advisor — Cognitive Bias Guide',
  description: 'Describe your product challenge and get relevant cognitive biases. Zero API calls.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body style={{ margin: 0, padding: 0, background: '#1C1917' }}>
        {children}
      </body>
    </html>
  );
}
