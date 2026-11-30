import { Link, NavLink, Outlet, ScrollRestoration } from 'react-router'
import { site } from '@/content/site'
import styles from './Layout.module.css'

const navItems = [
  { to: '/work', label: 'Work' },
  { to: '/about', label: 'About' },
] as const

export function Layout() {
  return (
    <div className={styles.shell}>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <header className={styles.header}>
        <nav className={styles.nav} aria-label="Main">
          <Link to="/">{site.name}</Link>
          <ul className={styles.navList} role="list">
            {navItems.map((item) => (
              <li key={item.to}>
                <NavLink to={item.to}>{item.label}</NavLink>
              </li>
            ))}
          </ul>
        </nav>
      </header>
      <main id="main" className={styles.main}>
        <Outlet />
      </main>
      <footer className={styles.footer}>
        <p>
          © {new Date().getFullYear()} {site.name}
        </p>
      </footer>
      <ScrollRestoration />
    </div>
  )
}
