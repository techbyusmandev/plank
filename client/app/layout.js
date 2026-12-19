import { Schibsted_Grotesk } from 'next/font/google';
import './globals.css';

const font = Schibsted_Grotesk({ subsets: ['latin'], variable: '--font-ui', display: 'swap' });

export const metadata = {
  title: { default: 'Plank, simple boards for shipping work', template: '%s | Plank' },
  description: 'Plan work on shared Kanban boards with drag-and-drop cards.',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={font.variable}>
      <body>{children}</body>
    </html>
  );
}
