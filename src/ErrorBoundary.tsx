import { Component, type ErrorInfo, type ReactNode } from "react";

type Props = {
  children: ReactNode;
  scope?: "app" | "section";
};

type State = {
  hasError: boolean;
};

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    void info;
    if (error.name === "ChunkLoadError") {
      window.dispatchEvent(new Event("vite:preloadError", { cancelable: true }));
    }
  }

  private retry = () => {
    this.setState({ hasError: false });
  };

  render() {
    if (!this.state.hasError) return this.props.children;
    const isSection = this.props.scope === "section";
    return (
      <main
        className={isSection ? "empty" : "center-screen"}
        role="alert"
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: "12px",
          padding: "24px",
          textAlign: "center",
        }}
      >
        <h2 style={{ margin: 0 }}>
          {isSection
            ? "Не удалось отобразить раздел"
            : "Произошла ошибка интерфейса"}
        </h2>
        <p style={{ margin: 0, maxWidth: "460px", opacity: 0.85 }}>
          Попробуйте обновить страницу. Если версия приложения обновилась,
          перезагрузка восстановит работу.
        </p>
        <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
          {isSection && (
            <button
              type="button"
              className="reset-date"
              onClick={this.retry}
            >
              Попробовать снова
            </button>
          )}
          <button
            type="button"
            className="reset-date"
            onClick={() => window.location.reload()}
          >
            Обновить страницу
          </button>
        </div>
      </main>
    );
  }
}
