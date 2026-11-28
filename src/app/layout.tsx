import type { Metadata } from 'next';
import { Lora, Oswald, Special_Elite, UnifrakturCook } from 'next/font/google';
import './globals.css';

const lora = Lora({ variable: '--font-lora', subsets: ['latin'] });
const oswald = Oswald({ variable: '--font-oswald', subsets: ['latin'] });
const specialElite = Special_Elite({
  variable: '--font-special-elite',
  subsets: ['latin'],
  weight: '400',
});
const unifraktur = UnifrakturCook({
  variable: '--font-unifraktur',
  subsets: ['latin'],
  weight: '700',
});

export const metadata: Metadata = {
  title: 'The Boolean Bulletin | The Watchdog Desk',
  description: 'A newsroom vocabulary game for copy editors. Beat the 120-second print deadline.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${lora.variable} ${oswald.variable} ${specialElite.variable} ${unifraktur.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}