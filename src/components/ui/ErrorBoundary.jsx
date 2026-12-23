import { Component } from "react";

/**
 * Catches unexpected rendering errors so users see a clear recovery message
 * instead of a blank page. The technical message helps the school report the
 * problem; no personal data is shown.
 */
export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error("Application render error:", error, info?.componentStack);
  }

  render() {
    if (this.state.error) {
      return (
        <div role="alert" style={{ maxWidth: 560, margin: "12vh auto", padding: "32px 24px", fontFamily: "system-ui, sans-serif", textAlign: "center", color: "#0f2540" }}>
          <h1 style={{ fontSize: "1.6rem", margin: "0 0 12px" }}>Something went wrong on this page</h1>
          <p style={{ margin: "0 0 8px", lineHeight: 1.5 }}>
            The page could not be displayed. Reload to try again. If the problem continues, contact the school office and
            mention what you were doing.
          </p>
          <p style={{ margin: "0 0 20px", fontSize: "0.8rem", color: "#8a3b12", wordBreak: "break-word" }}>
            Technical detail: {String(this.state.error?.message || this.state.error)}
          </p>
          <button
            type="button"
            onClick={() => {
              this.setState({ error: null });
              window.location.reload();
            }}
            style={{ padding: "10px 22px", border: 0, borderRadius: 6, background: "#0f2540", color: "#fff", fontSize: "0.9rem", cursor: "pointer" }}
          >
            Reload page
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
