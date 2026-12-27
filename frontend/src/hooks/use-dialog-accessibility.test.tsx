import { useState } from "react";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import { useDialogAccessibility } from "./use-dialog-accessibility";

interface TestDialogProps {
  canClose?: boolean;
  onClose: () => void;
}

function TestDialog({ canClose = true, onClose }: TestDialogProps) {
  const dialogRef = useDialogAccessibility<HTMLDivElement>({
    onClose,
    canClose,
  });

  return (
    <div ref={dialogRef} role="dialog" aria-modal="true" tabIndex={-1}>
      <button type="button" aria-label="First action">
        First
      </button>
      <button type="button" aria-label="Last action">
        Last
      </button>
    </div>
  );
}

function ConditionalDialog({ onClose }: { onClose: () => void }) {
  const [open, setOpen] = useState(false);
  const dialogRef = useDialogAccessibility<HTMLDivElement>({
    onClose: () => {
      onClose();
      setOpen(false);
    },
    enabled: open,
  });

  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Open dialog
      </button>
      {open && (
        <div ref={dialogRef} role="dialog" tabIndex={-1}>
          <button type="button">Dialog action</button>
        </div>
      )}
    </>
  );
}

describe("useDialogAccessibility", () => {
  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, "getClientRects").mockReturnValue({
      0: {} as DOMRect,
      length: 1,
      item: (index: number) => (index === 0 ? ({} as DOMRect) : null),
      [Symbol.iterator]: function* () {
        yield {} as DOMRect;
      },
    } as DOMRectList);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("moves focus into the dialog when it opens", () => {
    const onClose = vi.fn();

    render(<TestDialog onClose={onClose} />);

    expect(screen.getByRole("button", { name: "First action" })).toHaveFocus();
  });

  it("prefers an autofocus element over the first focusable element", () => {
    const onClose = vi.fn();

    function DialogWithAutofocus() {
      const dialogRef = useDialogAccessibility<HTMLDivElement>({ onClose });

      return (
        <div ref={dialogRef} role="dialog" tabIndex={-1}>
          <button type="button">First</button>
          <button
            type="button"
            ref={(element) => element?.setAttribute("autofocus", "")}
          >
            Preferred
          </button>
        </div>
      );
    }

    render(<DialogWithAutofocus />);

    expect(screen.getByRole("button", { name: "Preferred" })).toHaveFocus();
  });

  it("wraps forward Tab from the last element to the first", () => {
    const onClose = vi.fn();

    render(<TestDialog onClose={onClose} />);

    const first = screen.getByRole("button", { name: "First action" });
    const last = screen.getByRole("button", { name: "Last action" });

    act(() => last.focus());
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Tab" });

    expect(first).toHaveFocus();
  });

  it("wraps backward Tab from the first element to the last", () => {
    const onClose = vi.fn();

    render(<TestDialog onClose={onClose} />);

    const first = screen.getByRole("button", { name: "First action" });
    const last = screen.getByRole("button", { name: "Last action" });

    act(() => first.focus());
    fireEvent.keyDown(screen.getByRole("dialog"), {
      key: "Tab",
      shiftKey: true,
    });

    expect(last).toHaveFocus();
  });

  it("keeps focus inside the dialog when focus moves outside", () => {
    const onClose = vi.fn();

    render(
      <>
        <button type="button">Outside</button>
        <TestDialog onClose={onClose} />
      </>,
    );

    act(() => screen.getByRole("button", { name: "Outside" }).focus());

    expect(screen.getByRole("button", { name: "First action" })).toHaveFocus();
  });

  it("calls onClose when Escape is pressed", () => {
    const onClose = vi.fn();

    render(<TestDialog onClose={onClose} />);

    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("does not close when Escape is pressed while closing is disabled", () => {
    const onClose = vi.fn();

    render(<TestDialog onClose={onClose} canClose={false} />);

    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });

    expect(onClose).not.toHaveBeenCalled();
  });

  it("restores focus to the trigger when the dialog closes", () => {
    const onClose = vi.fn();

    render(<ConditionalDialog onClose={onClose} />);

    const trigger = screen.getByRole("button", { name: "Open dialog" });
    act(() => trigger.focus());

    fireEvent.click(trigger);

    expect(screen.getByRole("button", { name: "Dialog action" })).toHaveFocus();

    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it("activates focus management when a conditionally rendered dialog opens", () => {
    const onClose = vi.fn();

    render(<ConditionalDialog onClose={onClose} />);

    fireEvent.click(screen.getByRole("button", { name: "Open dialog" }));

    expect(screen.getByRole("button", { name: "Dialog action" })).toHaveFocus();
  });
});

describe("useDialogAccessibility scroll locking", () => {
  afterEach(() => {
    cleanup();
    document.body.style.overflow = "";
  });

  it("locks background scrolling while the dialog is open and restores it on close", () => {
    const onClose = vi.fn();

    document.body.style.overflow = "auto";

    render(<ConditionalDialog onClose={onClose} />);

    fireEvent.click(screen.getByRole("button", { name: "Open dialog" }));

    expect(document.body.style.overflow).toBe("hidden");

    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(document.body.style.overflow).toBe("auto");
  });

  it("restores the original body overflow when the dialog unmounts", () => {
    const onClose = vi.fn();

    document.body.style.overflow = "scroll";

    const { unmount } = render(<TestDialog onClose={onClose} />);

    expect(document.body.style.overflow).toBe("hidden");

    unmount();

    expect(document.body.style.overflow).toBe("scroll");
  });
});

describe("useDialogAccessibility nested dialogs", () => {
  afterEach(() => {
    cleanup();
    document.body.style.overflow = "";
  });

  it("keeps background scrolling locked until the last dialog closes", () => {
    const onClose = vi.fn();

    function NestedDialogs() {
      const [innerOpen, setInnerOpen] = useState(false);

      const outerRef = useDialogAccessibility<HTMLDivElement>({
        onClose,
      });

      const innerRef = useDialogAccessibility<HTMLDivElement>({
        onClose: () => setInnerOpen(false),
        enabled: innerOpen,
      });

      return (
        <div ref={outerRef} role="dialog" aria-label="Outer dialog" tabIndex={-1}>
          <button type="button" onClick={() => setInnerOpen(true)}>
            Open inner dialog
          </button>
          {innerOpen && (
            <div ref={innerRef} role="dialog" aria-label="Inner dialog" tabIndex={-1}>
              <button type="button">Inner action</button>
            </div>
          )}
        </div>
      );
    }

    document.body.style.overflow = "auto";

    render(<NestedDialogs />);

    fireEvent.click(screen.getByRole("button", { name: "Open inner dialog" }));

    expect(document.body.style.overflow).toBe("hidden");

    fireEvent.keyDown(screen.getByRole("dialog", { name: "Inner dialog" }), {
      key: "Escape",
    });

    expect(screen.queryByRole("dialog", { name: "Inner dialog" })).not.toBeInTheDocument();
    expect(document.body.style.overflow).toBe("hidden");
  });
});
