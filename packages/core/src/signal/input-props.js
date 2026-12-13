// Input types that are not text fields: no caret, no soft keyboard.
const NON_TEXT_INPUT_TYPES = new Set([
  'checkbox',
  'radio',
  'range',
  'button',
  'submit',
  'reset',
  'hidden',
  'file',
  'color',
  'image',
]);

/** A text field (input of a text type, textarea, TextInput): a node the soft keyboard edits. */
export function isTextFieldRec(rec) {
  const t = rec.type;
  if (t === 'textarea' || t === 'TextInput' || t === 'bake-textinput') return true;
  return t === 'input' && !NON_TEXT_INPUT_TYPES.has(String(rec.props?.type || '').toLowerCase());
}

function inferKeyboardType(props) {
  if (props.keyboardType) return String(props.keyboardType);
  const mode = String(props.inputMode ?? props.inputmode ?? props.type ?? '').toLowerCase();
  if (mode === 'email') return 'email-address';
  if (mode === 'numeric' || mode === 'number') return 'number-pad';
  if (mode === 'decimal') return 'decimal-pad';
  if (mode === 'tel') return 'phone-pad';
  if (mode === 'url') return 'url';
  return undefined;
}

export function applyInputPropsPayload(bn, rec, props, isInitial) {
  const h = rec.handle;
  if (!h) return;
  const isSwiftField = rec.type === 'swiftui-textfield' || rec.type === 'swiftui-securefield';
  const inputType = String(props.type || '').toLowerCase();
  const isRange = rec.type === 'swiftui-slider' || (rec.type === 'input' && inputType === 'range');
  const isTextLike =
    isSwiftField ||
    rec.type === 'TextInput' ||
    rec.type === 'bake-textinput' ||
    rec.type === 'textarea' ||
    (rec.type === 'input' && inputType !== 'checkbox' && inputType !== 'radio' && inputType !== 'range');

  if (isRange) {
    const min = props.min !== undefined ? Number(props.min) : 0;
    const max = props.max !== undefined ? Number(props.max) : 1;
    const rawVal =
      props.value !== undefined
        ? props.value
        : isInitial && props.defaultValue !== undefined
          ? props.defaultValue
          : undefined;
    const value = rawVal !== undefined ? Number(rawVal) : min;
    if (typeof bn.attr === 'function') {
      bn.attr(h, 'type', 'range');
      bn.attr(h, 'min', String(min));
      bn.attr(h, 'max', String(max));
      if (props.step !== undefined) bn.attr(h, 'step', String(props.step));
      bn.attr(h, 'value', String(value));
    }
    const payload = { min, max, value };
    if (props.step !== undefined) payload.step = Number(props.step);
    const json = JSON.stringify(payload);
    if (json !== rec.lastInputPayload && typeof bn.customPayload === 'function') {
      bn.customPayload(h, json);
      rec.lastInputPayload = json;
    }
    return;
  }

  if (!isTextLike) return;

  // Apply defaultValue as initial value when value/text is undefined
  if (isInitial && props.value === undefined && props.text === undefined && props.defaultValue !== undefined) {
    if (typeof bn.attr === 'function') bn.attr(h, 'value', String(props.defaultValue));
    rec.lastValue = String(props.defaultValue);
  } else if (props.value !== undefined) {
    rec.lastValue = String(props.value);
  } else if (props.text !== undefined) {
    rec.lastValue = String(props.text);
  }

  const secure = Boolean(props.secureTextEntry || inputType === 'password' || rec.type === 'swiftui-securefield');
  if (secure && typeof bn.attr === 'function') {
    bn.attr(h, 'secureTextEntry', 'true');
  }

  const payload = {};
  if (props.placeholder !== undefined) payload.placeholder = String(props.placeholder);
  if (props.value !== undefined) payload.value = String(props.value);
  else if (props.text !== undefined) payload.value = String(props.text);
  else if (isInitial && props.defaultValue !== undefined) payload.value = String(props.defaultValue);
  if (props.defaultValue !== undefined) payload.defaultValue = String(props.defaultValue);
  if (secure || props.secureTextEntry !== undefined) payload.secureTextEntry = secure;
  if (props.type !== undefined) payload.type = String(props.type);
  if (props.min !== undefined) payload.min = props.min;
  if (props.max !== undefined) payload.max = props.max;
  if (props.step !== undefined) payload.step = props.step;
  if (props.readOnly !== undefined) payload.readOnly = Boolean(props.readOnly);
  if (props.maxLength !== undefined) payload.maxLength = Number(props.maxLength);
  const inputMode = props.inputMode ?? props.inputmode;
  const enterKeyHint = props.enterKeyHint ?? props.enterkeyhint;
  const autoCapitalize = props.autoCapitalize ?? props.autocapitalize;
  const autoCorrect = props.autoCorrect ?? props.autocorrect;
  const spellCheck = props.spellCheck ?? props.spellcheck;
  const autoComplete = props.autoComplete ?? props.autocomplete;

  if (inputMode !== undefined) payload.inputMode = String(inputMode);
  if (enterKeyHint !== undefined) payload.enterKeyHint = String(enterKeyHint);
  const kb = inferKeyboardType(props);
  if (kb !== undefined) payload.keyboardType = kb;
  if (props['data-bake-keyboard'] !== undefined) payload.bakeKeyboard = String(props['data-bake-keyboard']);
  if (autoCapitalize !== undefined) payload.autoCapitalize = String(autoCapitalize);
  if (autoCorrect !== undefined) payload.autoCorrect = autoCorrect;
  if (spellCheck !== undefined) payload.spellCheck = spellCheck === 'false' ? false : Boolean(spellCheck);
  if (autoComplete !== undefined) payload.autoComplete = String(autoComplete);
  const retKey = props.returnKeyType ?? enterKeyHint;
  if (retKey !== undefined) payload.returnKeyType = String(retKey);

  if (Object.keys(payload).length > 0 && typeof bn.customPayload === 'function') {
    const json = JSON.stringify(payload);
    if (json !== rec.lastInputPayload) {
      bn.customPayload(h, json);
      rec.lastInputPayload = json;
    }
  }
}
