use std::io::Read;

pub fn list_expression_names(dir: &std::path::Path) -> Vec<String> {
    let Ok(entries) = std::fs::read_dir(dir.join("素材库")) else { return Vec::new(); };
    let mut names = entries.filter_map(|entry| {
        let path = entry.ok()?.path();
        let meta = path.symlink_metadata().ok()?;
        if !meta.is_file() || !path.extension()?.to_string_lossy().eq_ignore_ascii_case("gif") { return None; }
        Some(path.file_stem()?.to_string_lossy().to_string())
    }).collect::<Vec<_>>();
    names.sort_by(|a,b| a.cmp(b));
    names.dedup();
    names
}

fn safe_name(action: &str) -> bool {
    !action.is_empty() && !action.contains("..") && !action.contains('/') && !action.contains('\\')
}

fn read_expression(dir: &std::path::Path, action: &str) -> Option<Vec<u8>> {
    if !safe_name(action) { return None; }
    let folder = if matches!(action, "kiss" | "jump") { dir.to_path_buf() } else { dir.join("素材库") };
    let stem = action.strip_suffix(".gif").unwrap_or(action);
    const MAX: u64 = 5 * 1024 * 1024;
    for ext in ["gif", "png", "jpg", "jpeg"] {
        let path = folder.join(format!("{stem}.{ext}"));
        let Ok(meta) = path.symlink_metadata() else { continue };
        if !meta.is_file() || meta.len() > MAX { return None; }
        let mut bytes = Vec::new();
        std::fs::File::open(path).ok()?.take(MAX + 1).read_to_end(&mut bytes).ok()?;
        return (bytes.len() <= MAX as usize).then_some(bytes);
    }
    None
}

#[tauri::command]
pub async fn custom_expression(action: String) -> tauri::ipc::Response {
    let bytes = std::env::current_exe().ok()
        .and_then(|exe| read_expression(&exe.parent()?.join("我的表情"), &action))
        .unwrap_or_default();
    tauri::ipc::Response::new(bytes)
}

#[tauri::command]
pub fn list_expressions() -> Vec<String> {
    std::env::current_exe().ok()
        .and_then(|exe| exe.parent().map(|dir| list_expression_names(&dir.join("我的表情"))))
        .unwrap_or_default()
}
