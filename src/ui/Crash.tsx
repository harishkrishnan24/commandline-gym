import { Component, type ReactNode } from 'react'
/** Last line of defence: progress is safe in storage, so a reload is always a fair offer. */
export class Crash extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null }
  static getDerivedStateFromError(error: Error) { return { error } }
  render() {
    const { error } = this.state
    if (!error) return this.props.children
    const url = `https://github.com/harishkrishnan24/commandline-gym/issues/new?title=${encodeURIComponent('Crash: ' + error.message)}&body=${encodeURIComponent(`What were you doing?\n\n\nPage: ${location.hash}\n\n${(error.stack ?? '').slice(0, 1200)}`)}`
    return (
      <main className="a-crash">
        <h1>The machine crashed</h1>
        <p>That is our fault, not yours. Your progress is saved in this browser.</p>
        <pre>{error.message}</pre>
        <p><button onClick={() => { location.hash = '#/'; location.reload() }}>Restart</button> <a href={url} target="_blank" rel="noreferrer">Report it on GitHub</a></p>
      </main>
    )
  }
}
