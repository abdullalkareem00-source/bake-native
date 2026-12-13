// The descriptor generated from a native module spec.
type ArgType =
  | 's'
  | 'n'
  | 'i'
  | 'b'
  | 'u'
  | { o: ArgType }
  | { a: ArgType }
  | { m: ArgType }
  | { e: string[] }
  | { r: string; f: [string, ArgType, 1?][] };

export declare function webSpec(name: string, members: Record<string, [0 | 1, ...ArgType[]]>): void;
