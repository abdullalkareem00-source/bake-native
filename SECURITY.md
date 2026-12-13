# Security policy

## Supported versions

Only the latest release and `main` receive security fixes.

## Reporting a vulnerability

Please do not open a public issue for a security problem.

Report it privately through GitHub: open the repository's **Security** tab and choose
**Report a vulnerability**. Include what is affected (the `bake` CLI, the build tools, a host
runtime, an update/bundle path, …), the steps to reproduce, and the impact you expect.

We aim to acknowledge a report within a week and to keep you updated until it is resolved. Once a
fix is released we will publish an advisory and credit you, unless you prefer to stay anonymous.

## Scope

Of particular interest:

- Loading or running a bundle the app did not intend to run (bundle or update signature checks).
- Native modules exposing more to JavaScript than they declare.
- The `bake` CLI or build tools executing untrusted input.
