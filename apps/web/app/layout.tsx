import Script from "next/script";
import "./globals.css";
import { SiteHeader } from "./components/SiteHeader";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body suppressHydrationWarning>
        <SiteHeader />
        <main className="main-wrap">{children}</main>
        <Script src="https://checkout.razorpay.com/v1/checkout.js" strategy="afterInteractive" />
        <footer className="site-footer">
          <div className="footer-grid">
            <div>
              <div className="brand" style={{ marginBottom: 8 }}>
                <span className="brand-mark">M</span>
                <span>MyDistrict</span>
              </div>
              <p style={{ margin: 0, maxWidth: 280, lineHeight: 1.6 }}>
                Book KYC-verified plumbers, electricians, and local home professionals in your district with transparent pricing.
              </p>
            </div>
            <div>
              <h4>Marketplace</h4>
              <div className="footer-links">
                <a href="/providers">Browse Services</a>
                <a href="/bookings">My Bookings</a>
                <a href="/become-provider">Become a Provider</a>
                <a href="/provider-dashboard">Provider Hub</a>
              </div>
            </div>
            <div>
              <h4>Company & Support</h4>
              <div className="footer-links">
                <a href="/about">About & How It Works</a>
                <a href="/help">Help Center & FAQ</a>
                <a href="/account">My Account</a>
              </div>
            </div>
            <div>
              <h4>Legal</h4>
              <div className="footer-links">
                <a href="/privacy">Privacy Policy</a>
                <a href="/terms">Terms of Service</a>
              </div>
            </div>
          </div>
          <div className="footer-bottom">
            © {new Date().getFullYear()} MyDistrict · Trusted Local Services Marketplace
          </div>
        </footer>
      </body>
    </html>
  );
}
