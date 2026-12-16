"""Wait for a browser condition without asking the game to evaluate a string."""
from time import monotonic


def wait_until(frame, condition, *, arg=None, polling=50, timeout=30000):
    # Playwright's wait_for_function uses eval, which the shipped CSP blocks.
    # Keep polling in the test process, with the normal script policy enabled.
    deadline = monotonic() + timeout / 1000
    while monotonic() < deadline:
        if frame.evaluate(condition, arg):
            return
        frame.wait_for_timeout(polling)
    raise AssertionError(f'Timed out waiting for {condition}')
