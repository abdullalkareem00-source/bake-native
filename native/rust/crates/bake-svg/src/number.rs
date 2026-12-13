pub(crate) struct Scanner<'a> {
    pub input: &'a str,
    pub index: usize,
}

impl<'a> Scanner<'a> {
    pub fn new(input: &'a str) -> Self {
        Self { input, index: 0 }
    }

    pub fn peek(&self) -> Option<u8> {
        self.input.as_bytes().get(self.index).copied()
    }

    pub fn skip(&mut self, predicate: impl Fn(u8) -> bool) {
        while self.peek().is_some_and(&predicate) {
            self.index += 1;
        }
    }

    pub fn separators(&mut self) {
        self.skip(|c| whitespace(c) || c == b',');
    }

    pub fn number(&mut self) -> Option<f64> {
        self.separators();
        let start = self.index;
        self.sign();
        let integer = self.digits();
        let fraction = if self.peek() == Some(b'.') {
            self.index += 1;
            self.digits()
        } else {
            false
        };
        if !integer && !fraction {
            self.index = start;
            return None;
        }
        if matches!(self.peek(), Some(b'e' | b'E')) {
            let exponent = self.index;
            self.index += 1;
            self.sign();
            if !self.digits() {
                self.index = exponent;
            }
        }
        self.input[start..self.index].parse().ok()
    }

    pub fn flag(&mut self) -> Option<bool> {
        self.separators();
        let flag = match self.peek()? {
            b'0' => false,
            b'1' => true,
            _ => return None,
        };
        self.index += 1;
        Some(flag)
    }

    pub fn numbers(&mut self) -> Vec<f64> {
        std::iter::from_fn(|| self.number()).collect()
    }

    fn digits(&mut self) -> bool {
        let start = self.index;
        self.skip(|c| c.is_ascii_digit());
        self.index != start
    }

    fn sign(&mut self) {
        if matches!(self.peek(), Some(b'+' | b'-')) {
            self.index += 1;
        }
    }
}

pub(crate) fn whitespace(c: u8) -> bool {
    matches!(c, b' ' | b'\t' | b'\n' | b'\r' | 0x0c)
}

pub(crate) fn trim_spaces(s: &str) -> &str {
    s.trim_matches(|ch| {
        matches!(
            ch,
            '\t' | ' ' | '\u{a0}' | '\u{1680}' | '\u{2000}'
                ..='\u{200b}' | '\u{202f}' | '\u{205f}' | '\u{3000}'
        )
    })
}

pub(crate) fn number_list(input: &str) -> Option<Vec<f64>> {
    let mut s = Scanner::new(input);
    let values = s.numbers();
    s.separators();
    s.peek().is_none().then_some(values)
}

pub(crate) fn trim_spaces_and_newlines(s: &str) -> &str {
    s.trim_matches(|ch: char| ch.is_whitespace() || ch == '\u{200b}')
}

// Swift's Double initializer also recognizes hexadecimal floating-point literals.
pub(crate) fn double(s: &str) -> Option<f64> {
    if let Ok(value) = s.parse::<f64>() {
        return Some(value);
    }
    let (sign, s) = match s.as_bytes().first() {
        Some(b'-') => (-1.0, &s[1..]),
        Some(b'+') => (1.0, &s[1..]),
        _ => (1.0, s),
    };
    let s = s.strip_prefix("0x")?;
    let (mantissa, exponent) = s.split_once(['p', 'P']).unwrap_or((s, "0"));
    let exponent = exponent.parse::<i32>().ok()?;
    let (whole, fraction) = mantissa.split_once('.').unwrap_or((mantissa, ""));
    if whole.is_empty() && fraction.is_empty() {
        return None;
    }
    let mut value = 0.0;
    for c in whole.chars() {
        value = value * 16.0 + f64::from(c.to_digit(16)?);
    }
    let mut place = 1.0;
    for c in fraction.chars() {
        place /= 16.0;
        value += place * f64::from(c.to_digit(16)?);
    }
    // Apply the scale in two steps to retain subnormal results.
    let value = if exponent < -1022 {
        value * 2.0_f64.powi(exponent.saturating_add(1022)) * f64::MIN_POSITIVE
    } else if value == 0.0 {
        value
    } else {
        value * 2.0_f64.powi(exponent)
    };
    Some(sign * value)
}
