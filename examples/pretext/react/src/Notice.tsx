// Shown when measuring fails (an old host core without __bakeMeasureText, for one).
export function Notice({ message }: { message: string }) {
  return (
    <div className="notice">
      <p className="notice-title">Text can't be measured here</p>
      <p className="notice-body">
        {message + ' Rebuild the host with a core that has @bake-native/react, then reopen this tab.'}
      </p>
    </div>
  );
}
