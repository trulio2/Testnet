import { lazy } from 'react'

const ErrorPage = lazy(() => import('./error/ErrorPage'))
const Home = lazy(() => import('./home/Home'))
const Changelog = lazy(() => import('./changelog/Changelog'))
const Backtest = lazy(() => import('./backtest/Backtest'))
const Performance = lazy(() => import('./performance/Performance'))
const Wallet = lazy(() => import('./wallet/Wallet'))

export { Backtest, ErrorPage, Home, Changelog, Performance, Wallet }
