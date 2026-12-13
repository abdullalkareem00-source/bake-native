// The messages of the Intl provider contract (native/rust/schema/intl.oschema): a sequence of
// fields, each a string (u32 little-endian byte length, then UTF-8) or a number (f64,
// little-endian). Shared by Hermes' Intl backend (PlatformIntlBake.cpp, which writes requests and
// reads answers) and the Windows provider (bake_intl_windows.cpp, which reads requests and writes
// answers). Strings are UTF-16 on both sides of this header, as Hermes and ICU keep them.
#pragma once

#include <cstddef>
#include <cstdint>
#include <cstring>
#include <string>

namespace bake_intl {

/// The bake_status a provider returns when the answer does not fit (`written` holds its length).
constexpr int32_t kBufferTooSmall = -8;
/// The bake_status of a call that failed.
constexpr int32_t kFailed = -10;

inline void appendUTF8(std::string &out, const char16_t *s, size_t n) {
  for (size_t i = 0; i < n; ++i) {
    uint32_t c = s[i];
    if (c >= 0xD800 && c <= 0xDBFF && i + 1 < n && s[i + 1] >= 0xDC00 && s[i + 1] <= 0xDFFF) {
      c = 0x10000 + ((c - 0xD800) << 10) + (s[i + 1] - 0xDC00);
      ++i;
    } else if (c >= 0xD800 && c <= 0xDFFF) {
      c = 0xFFFD;
    }
    if (c < 0x80) {
      out.push_back(char(c));
    } else if (c < 0x800) {
      out.push_back(char(0xC0 | (c >> 6)));
      out.push_back(char(0x80 | (c & 0x3F)));
    } else if (c < 0x10000) {
      out.push_back(char(0xE0 | (c >> 12)));
      out.push_back(char(0x80 | ((c >> 6) & 0x3F)));
      out.push_back(char(0x80 | (c & 0x3F)));
    } else {
      out.push_back(char(0xF0 | (c >> 18)));
      out.push_back(char(0x80 | ((c >> 12) & 0x3F)));
      out.push_back(char(0x80 | ((c >> 6) & 0x3F)));
      out.push_back(char(0x80 | (c & 0x3F)));
    }
  }
}

inline std::u16string fromUTF8(const uint8_t *p, size_t n) {
  std::u16string out;
  out.reserve(n);
  for (size_t i = 0; i < n;) {
    uint32_t c = p[i];
    size_t len = c < 0x80 ? 1 : (c >> 5) == 6 ? 2 : (c >> 4) == 14 ? 3 : (c >> 3) == 30 ? 4 : 0;
    if (len == 0 || i + len > n) {
      out.push_back(0xFFFD);
      ++i;
      continue;
    }
    if (len > 1) {
      c &= 0xFFu >> (len + 1);
      for (size_t k = 1; k < len; ++k)
        c = (c << 6) | (p[i + k] & 0x3F);
    }
    i += len;
    if (c >= 0x10000) {
      c -= 0x10000;
      out.push_back(char16_t(0xD800 + (c >> 10)));
      out.push_back(char16_t(0xDC00 + (c & 0x3FF)));
    } else {
      out.push_back(char16_t(c));
    }
  }
  return out;
}

/// Writes a message field by field.
class Writer {
 public:
  Writer &str(const std::u16string &s) {
    std::string utf8;
    appendUTF8(utf8, s.data(), s.size());
    return raw(utf8);
  }
  Writer &str(const char *ascii) {
    return raw(ascii);
  }
  Writer &num(double x) {
    char b[8];
    std::memcpy(b, &x, 8);
    bytes_.append(b, 8);
    return *this;
  }
  const std::string &bytes() const {
    return bytes_;
  }

 private:
  Writer &raw(const std::string &utf8) {
    uint32_t n = uint32_t(utf8.size());
    char len[4] = {char(n), char(n >> 8), char(n >> 16), char(n >> 24)};
    bytes_.append(len, 4);
    bytes_.append(utf8);
    return *this;
  }
  std::string bytes_;
};

/// Reads a message field by field, in the order its call defines. Reading past the end gives
/// empty strings and zeros.
class Reader {
 public:
  Reader(const uint8_t *p, size_t n) : bytes_(reinterpret_cast<const char *>(p), n) {}
  explicit Reader(std::string bytes) : bytes_(std::move(bytes)) {}
  bool atEnd() const {
    return at_ >= bytes_.size();
  }
  std::u16string str() {
    if (at_ + 4 > bytes_.size()) {
      at_ = bytes_.size();
      return {};
    }
    const auto *p = reinterpret_cast<const uint8_t *>(bytes_.data()) + at_;
    size_t n = size_t(p[0]) | size_t(p[1]) << 8 | size_t(p[2]) << 16 | size_t(p[3]) << 24;
    at_ += 4;
    if (at_ + n > bytes_.size())
      n = bytes_.size() - at_;
    auto s = fromUTF8(p + 4, n);
    at_ += n;
    return s;
  }
  double num() {
    double x = 0;
    if (at_ + 8 <= bytes_.size())
      std::memcpy(&x, bytes_.data() + at_, 8);
    at_ += 8;
    return x;
  }

 private:
  std::string bytes_;
  size_t at_ = 0;
};

/// Copies an answer into a provider call's out buffer: 0, or kBufferTooSmall with the length.
inline int32_t deliver(const std::string &answer, uint8_t *out, size_t cap, size_t *written) {
  *written = answer.size();
  if (answer.size() > cap)
    return kBufferTooSmall;
  if (!answer.empty())
    std::memcpy(out, answer.data(), answer.size());
  return 0;
}

} // namespace bake_intl
