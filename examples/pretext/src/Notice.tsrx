// Shown when measuring fails (an old host core without __bakeMeasureText, for one).

export function Notice(props) @{
  <div class="notice">
    <p class="notice-title">Text can't be measured here</p>
    <p class="notice-body">{props.message + ' Rebuild the host with a core that has @bake-native/octane, then reopen this tab.'}</p>
  </div>
}
