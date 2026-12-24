import "./globals.css";

export const metadata = {
  title: "CricketScore Pro — Live Cricket Scoring",
  description: "Ball-by-ball cricket live scoring, scorecards, commentary and match history.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
