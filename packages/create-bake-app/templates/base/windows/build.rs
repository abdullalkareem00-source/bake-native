fn main() {
    println!("cargo:rerun-if-env-changed=BAKE_DESKTOP_RC");
    println!("cargo:rerun-if-env-changed=BAKE_DESKTOP_CONFIG");
    println!("cargo:rustc-link-arg=/MANIFEST:NO");
    let rc = std::env::var_os("BAKE_DESKTOP_RC").expect("run pnpm build:windows");
    embed_resource::compile(rc, embed_resource::NONE)
        .manifest_required()
        .expect("embed the app manifest and icon");
}
