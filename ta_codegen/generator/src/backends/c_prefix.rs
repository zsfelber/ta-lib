use crate::ir::FuncDef;
use std::io;
use std::path::{Path, PathBuf};

const HEADER_SUFFIXES: &[&str] = &[
    "abstract",
    "common",
    "defs",
    "func",
    "libc",
    "runtime_stream",
];

fn source_file_names(funcs: &[FuncDef], prefix: &str) -> Vec<(String, String)> {
    let lower = prefix.to_ascii_lowercase();
    let mut names = funcs
        .iter()
        .map(|func| {
            (
                format!("ta_{}.c", func.name),
                format!("{lower}_{}.c", func.name),
            )
        })
        .collect::<Vec<_>>();
    names.extend(
        [
            "ta_utility.c",
            "ta_utility.h",
            "ta_abstract.c",
            "ta_def_ui.c",
            "ta_def_ui.h",
            "ta_frame_priv.h",
            "ta_frame.c",
            "ta_frame.h",
            "ta_func_api.c",
            "ta_group_idx.c",
            "ta_bench_cg.c",
            "ta_bench_stream.c",
            "ta_bench_icount.c",
            "ta_codegen_serve.c",
            "ta_runtime_stream.c",
        ]
        .into_iter()
        .map(|name| {
            (
                name.to_string(),
                name.replacen("ta_", &format!("{lower}_"), 1),
            )
        }),
    );
    names
}

pub fn render_prefixed_include(prefix: &str, suffix: &str) -> String {
    format!("{}_{}.h", prefix.to_ascii_lowercase(), suffix)
}

pub fn render_prefixed_guard(prefix: &str, suffix: &str) -> String {
    format!(
        "{}_{}_H",
        prefix.to_ascii_uppercase(),
        suffix.to_ascii_uppercase()
    )
}

fn identifier_map(funcs: &[FuncDef], prefix: &str) -> Vec<(String, String)> {
    let upper = prefix.to_ascii_uppercase();
    let mut names = Vec::new();
    for func in funcs {
        let name = func.name.to_ascii_uppercase();
        names.push((format!("TA_S_{name}"), format!("{upper}_S_{name}")));
        names.push((format!("TA_{name}"), format!("{upper}_{name}")));
    }
    for symbol in [
        "TA_FindRuntimeStreamEntry",
        "TA_RuntimeStreamEntryCount",
        "TA_RuntimeStreamEntryAt",
    ] {
        names.push((
            symbol.to_string(),
            symbol.replacen("TA_", &format!("{upper}_"), 1),
        ));
    }
    names.push((
        "TA_FUNC_STREAM_PRIVATE_H".to_string(),
        format!("{upper}_FUNC_STREAM_PRIVATE_H"),
    ));
    names
}

fn abstract_identifier_map(funcs: &[FuncDef], prefix: &str) -> Vec<(String, String)> {
    let upper = prefix.to_ascii_uppercase();
    let mut names = identifier_map(funcs, prefix);
    for symbol in [
        "TA_GroupTableAlloc",
        "TA_GroupTableFree",
        "TA_ForEachFunc",
        "TA_FuncTableAlloc",
        "TA_FuncTableFree",
        "TA_GetFuncHandle",
        "TA_GetFuncInfo",
        "TA_GetFuncAttributes",
        "TA_GetInputParameterInfo",
        "TA_GetOptInputParameterInfo",
        "TA_GetOutputParameterInfo",
        "TA_ParamHolderAlloc",
        "TA_ParamHolderFree",
        "TA_SetInputParamIntegerPtr",
        "TA_SetInputParamRealPtr",
        "TA_SetInputParamPricePtr",
        "TA_SetOptInputParamInteger",
        "TA_SetOptInputParamReal",
        "TA_SetOutputParamIntegerPtr",
        "TA_SetOutputParamRealPtr",
        "TA_GetLookback",
        "TA_GetDisplayShift",
        "TA_CallFunc",
        "TA_FunctionDescriptionXML",
        "TA_StrCmpNoCase",
        "TA_FuncDef",
        "TA_MA_TypeList",
        "TA_MA_TypeDataPair",
    ] {
        names.push((
            symbol.to_string(),
            symbol.replacen("TA_", &format!("{upper}_"), 1),
        ));
    }
    for symbol in [
        "TA_DEF",
        "TA_INFO",
        "TA_GroupId",
        "TA_GroupString",
        "TA_NB_GROUP_ID",
        "TA_PerGroupFunc",
        "TA_PerGroupFuncDef",
        "TA_PerGroupSize",
        "TA_TotalNbFunction",
        "TA_",
    ] {
        names.push((
            symbol.to_string(),
            symbol.replacen("TA_", &format!("{upper}_"), 1),
        ));
    }
    for symbol in [
        "ADD_TO_TABLE",
        "DEF_FUNCTION_ATTRIBUTES",
        "DEF_FUNCTION",
        "DEF_MATH_UNARY_OPERATOR",
        "DEF_MATH_BINARY_OPERATOR",
        "SIZE_GROUP",
    ] {
        names.push((symbol.to_string(), format!("{upper}_{symbol}")));
    }
    names
}

fn prefixed_abstract_api(prefix: &str) -> String {
    let upper = prefix.to_ascii_uppercase();
    format!(
        "#ifdef __cplusplus\n\
         extern \"C\" {{\n\
         #endif\n\
         TA_LIB_API TA_RetCode {upper}_GroupTableAlloc(TA_StringTable **table);\n\
         TA_LIB_API TA_RetCode {upper}_GroupTableFree(TA_StringTable *table);\n\
         TA_LIB_API TA_RetCode {upper}_ForEachFunc(TA_CallForEachFunc functionToCall, void *opaqueData);\n\
         TA_LIB_API TA_RetCode {upper}_FuncTableAlloc(const char *group, TA_StringTable **table);\n\
         TA_LIB_API TA_RetCode {upper}_FuncTableFree(TA_StringTable *table);\n\
         TA_LIB_API TA_RetCode {upper}_GetFuncHandle(const char *name, const TA_FuncHandle **handle);\n\
         TA_LIB_API TA_RetCode {upper}_GetFuncInfo(const TA_FuncHandle *handle, const TA_FuncInfo **funcInfo);\n\
         TA_LIB_API TA_RetCode {upper}_GetFuncAttributes(const TA_FuncHandle *handle, const char **json);\n\
         TA_LIB_API TA_RetCode {upper}_GetInputParameterInfo(const TA_FuncHandle *handle, unsigned int paramIndex, const TA_InputParameterInfo **info);\n\
         TA_LIB_API TA_RetCode {upper}_GetOptInputParameterInfo(const TA_FuncHandle *handle, unsigned int paramIndex, const TA_OptInputParameterInfo **info);\n\
         TA_LIB_API TA_RetCode {upper}_GetOutputParameterInfo(const TA_FuncHandle *handle, unsigned int paramIndex, const TA_OutputParameterInfo **info);\n\
         TA_LIB_API TA_RetCode {upper}_ParamHolderAlloc(const TA_FuncHandle *handle, TA_ParamHolder **allocatedParams);\n\
         TA_LIB_API TA_RetCode {upper}_ParamHolderFree(TA_ParamHolder *params);\n\
         TA_LIB_API TA_RetCode {upper}_SetInputParamIntegerPtr(TA_ParamHolder *params, unsigned int paramIndex, const TA_Integer *value);\n\
         TA_LIB_API TA_RetCode {upper}_SetInputParamRealPtr(TA_ParamHolder *params, unsigned int paramIndex, const TA_Real *value);\n\
         TA_LIB_API TA_RetCode {upper}_SetInputParamPricePtr(TA_ParamHolder *params, unsigned int paramIndex, const TA_Real *open, const TA_Real *high, const TA_Real *low, const TA_Real *close, const TA_Real *volume, const TA_Real *openInterest);\n\
         TA_LIB_API TA_RetCode {upper}_SetOptInputParamInteger(TA_ParamHolder *params, unsigned int paramIndex, TA_Integer optInValue);\n\
         TA_LIB_API TA_RetCode {upper}_SetOptInputParamReal(TA_ParamHolder *params, unsigned int paramIndex, TA_Real optInValue);\n\
         TA_LIB_API TA_RetCode {upper}_SetOutputParamIntegerPtr(TA_ParamHolder *params, unsigned int paramIndex, TA_Integer *out);\n\
         TA_LIB_API TA_RetCode {upper}_SetOutputParamRealPtr(TA_ParamHolder *params, unsigned int paramIndex, TA_Real *out);\n\
         TA_LIB_API TA_RetCode {upper}_GetLookback(const TA_ParamHolder *params, TA_Integer *lookback);\n\
         TA_LIB_API TA_RetCode {upper}_GetDisplayShift(const TA_ParamHolder *params, unsigned int outputIdx, TA_Integer *displayShift);\n\
         TA_LIB_API TA_RetCode {upper}_CallFunc(const TA_ParamHolder *params, TA_Integer startIdx, TA_Integer endIdx, TA_Integer *outBegIdx, TA_Integer *outNbElement);\n\
         TA_LIB_API const char *{upper}_FunctionDescriptionXML(void);\n\
         #ifdef __cplusplus\n\
         }}\n\
         #endif\n"
    )
}

pub fn prefix_local_identifiers(text: &str, funcs: &[FuncDef], prefix: &str) -> String {
    replace_c_identifiers(text, &identifier_map(funcs, prefix))
}

fn prefix_abstract_identifiers(text: &str, funcs: &[FuncDef], prefix: &str) -> String {
    replace_c_identifiers(text, &abstract_identifier_map(funcs, prefix))
}

fn replace_c_identifiers(text: &str, replacements: &[(String, String)]) -> String {
    let mut out = String::with_capacity(text.len());
    let mut cursor = 0;
    let bytes = text.as_bytes();
    while cursor < bytes.len() {
        let literal_end = if bytes[cursor..].starts_with(b"//") {
            Some(
                text[cursor..]
                    .find('\n')
                    .map_or(bytes.len(), |offset| cursor + offset),
            )
        } else if bytes[cursor..].starts_with(b"/*") {
            Some(
                text[cursor..]
                    .find("*/")
                    .map_or(bytes.len(), |offset| cursor + offset + 2),
            )
        } else if matches!(bytes[cursor], b'"' | b'\'') {
            let quote = bytes[cursor];
            let mut end = cursor + 1;
            while end < bytes.len() {
                if bytes[end] == b'\\' {
                    end = (end + 2).min(bytes.len());
                } else if bytes[end] == quote {
                    end += 1;
                    break;
                } else {
                    end += 1;
                }
            }
            Some(end)
        } else {
            None
        };
        if let Some(end) = literal_end {
            out.push_str(&text[cursor..end]);
            cursor = end;
        } else if bytes[cursor].is_ascii_alphabetic() || bytes[cursor] == b'_' {
            let start = cursor;
            cursor += 1;
            while cursor < bytes.len()
                && (bytes[cursor].is_ascii_alphanumeric() || bytes[cursor] == b'_')
            {
                cursor += 1;
            }
            let identifier = &text[start..cursor];
            if let Some((from, to)) = replacements.iter().find(|(from, _)| {
                identifier == from
                    || identifier
                        .strip_prefix(from)
                        .is_some_and(|tail| tail.starts_with('_'))
            }) {
                out.push_str(to);
                out.push_str(&identifier[from.len()..]);
            } else {
                out.push_str(identifier);
            }
        } else {
            let ch = text[cursor..].chars().next().expect("cursor is in bounds");
            out.push(ch);
            cursor += ch.len_utf8();
        }
    }
    out
}

fn header_with_includes(prefix: &str, suffix: &str, includes: &[String], body: &str) -> String {
    let guard = render_prefixed_guard(prefix, suffix);
    let mut out = format!("#ifndef {guard}\n#define {guard}\n\n");
    for include in includes {
        out.push_str(&format!("#include \"{include}\"\n"));
    }
    if !includes.is_empty() || !body.is_empty() {
        out.push('\n');
    }
    out.push_str(body);
    if !body.is_empty() && !body.ends_with('\n') {
        out.push('\n');
    }
    out.push_str(&format!("\n#endif /* {guard} */\n"));
    out
}

pub fn write_dependency_overlays(root: &Path, funcs: &[FuncDef], prefix: &str) -> io::Result<()> {
    let include_dir = root.join("include");
    std::fs::create_dir_all(&include_dir)?;
    let mut overlays = Vec::new();
    for suffix in HEADER_SUFFIXES {
        if *suffix == "func" {
            overlays.push((
                include_dir.join(render_prefixed_include(prefix, suffix)),
                crate::backends::ta_abstract_c::render_prefixed_func_header(funcs, prefix),
            ));
            continue;
        }
        let body = if *suffix == "runtime_stream" {
            let upper = prefix.to_ascii_uppercase();
            format!(
                "#ifdef __cplusplus\n\
                extern \"C\" {{\n\
                #endif\n\
                TA_LIB_API const TA_RuntimeStreamEntry *{upper}_FindRuntimeStreamEntry(const char *func_name);\n\
                TA_LIB_API size_t {upper}_RuntimeStreamEntryCount(void);\n\
                TA_LIB_API const TA_RuntimeStreamEntry *{upper}_RuntimeStreamEntryAt(size_t index);\n\
                #ifdef __cplusplus\n\
                }}\n\
                #endif\n"
            )
        } else if *suffix == "abstract" {
            prefixed_abstract_api(prefix)
        } else {
            String::new()
        };
        let includes = match *suffix {
            "common" => vec!["ta_common.h".to_string()],
            "defs" => vec!["ta_defs.h".to_string()],
            "func" => vec!["ta_func.h".to_string()],
            "abstract" => vec!["ta_abstract.h".to_string()],
            "libc" => vec![
                "ta_libc.h".to_string(),
                render_prefixed_include(prefix, "common"),
                render_prefixed_include(prefix, "defs"),
                render_prefixed_include(prefix, "func"),
                render_prefixed_include(prefix, "abstract"),
                render_prefixed_include(prefix, "runtime_stream"),
            ],
            "runtime_stream" => vec!["ta_runtime_stream.h".to_string()],
            _ => unreachable!(),
        };
        let header = header_with_includes(prefix, suffix, &includes, &body);
        overlays.push((
            include_dir.join(render_prefixed_include(prefix, suffix)),
            header,
        ));
    }

    for (path, contents) in overlays {
        crate::emit::write_if_changed(&path, &contents)?;
    }
    Ok(())
}

pub fn rewrite_generated_c_tree(root: &Path, funcs: &[FuncDef], prefix: &str) -> io::Result<()> {
    let mut files = Vec::new();
    collect_c_headers(&root.join("src"), &mut files)?;
    collect_c_headers(&root.join("ta_codegen/output/c/tools"), &mut files)?;

    let names = identifier_map(funcs, prefix);
    let abstract_dir = root.join("src/ta_abstract");
    let source_names = source_file_names(funcs, prefix);
    let includes = HEADER_SUFFIXES
        .iter()
        .map(|suffix| {
            (
                format!("\"ta_{suffix}.h\""),
                format!("\"{}\"", render_prefixed_include(prefix, suffix)),
            )
        })
        .collect::<Vec<_>>();

    for path in files {
        let original = std::fs::read_to_string(&path)?;
        let mut rewritten = if path.starts_with(&abstract_dir) {
            prefix_abstract_identifiers(&original, funcs, prefix)
        } else {
            replace_c_identifiers(&original, &names)
        };
        for (from, to) in &includes {
            rewritten = rewritten.replace(from, to);
        }
        for (from, to) in &source_names {
            rewritten = rewritten.replace(from, to);
        }
        rewritten = rewritten.replace(
            "ta_func_stream_private.h",
            &format!("{}_func_stream_private.h", prefix.to_ascii_lowercase()),
        );
        if rewritten != original {
            crate::emit::write_if_changed(&path, &rewritten)?;
        }
    }
    Ok(())
}

fn rename_generated_source_files(root: &Path, funcs: &[FuncDef], prefix: &str) -> io::Result<()> {
    let dirs = [
        root.join("src/ta_func"),
        root.join("src/ta_abstract"),
        root.join("src/ta_abstract/frames"),
        root.join("ta_codegen/output/c/tools"),
    ];
    for (from, to) in source_file_names(funcs, prefix) {
        let Some(source) = dirs.iter().map(|dir| dir.join(&from)).find(|p| p.exists()) else {
            continue;
        };
        let dir = source
            .parent()
            .expect("generated source has a parent directory");
        let destination = dir.join(&to);
        if source == destination {
            continue;
        }
        // Keep an existing prefixed helper, which may contain project changes.
        if matches!(from.as_str(), "ta_utility.c" | "ta_utility.h") && destination.exists() {
            std::fs::remove_file(&source)?;
            continue;
        }
        if from == "ta_runtime_stream.c" && destination.exists() {
            std::fs::remove_file(&source)?;
            continue;
        }
        if destination.exists() {
            std::fs::remove_file(&destination)?;
        }
        std::fs::rename(&source, &destination)?;
        println!("  {from} -> {}", destination.display());
    }
    Ok(())
}

fn collect_c_headers(dir: &Path, files: &mut Vec<PathBuf>) -> io::Result<()> {
    if !dir.exists() {
        return Ok(());
    }
    for entry in std::fs::read_dir(dir)? {
        let path = entry?.path();
        if path.is_dir() {
            collect_c_headers(&path, files)?;
        } else if matches!(
            path.extension().and_then(|ext| ext.to_str()),
            Some("c" | "h")
        ) {
            files.push(path);
        }
    }
    Ok(())
}

pub fn remove_dependency_headers(root: &Path) -> io::Result<()> {
    let include_dir = root.join("include");
    for suffix in HEADER_SUFFIXES {
        let path = include_dir.join(format!("ta_{suffix}.h"));
        if path.exists() {
            std::fs::remove_file(path)?;
        }
    }
    Ok(())
}

fn copy_dependency_utility(root: &Path, dependency_root: &Path) -> io::Result<()> {
    let output_dir = root.join("src/ta_func");
    std::fs::create_dir_all(&output_dir)?;
    let dependency_dir = dependency_root.join("src/ta_func");
    for name in ["ta_utility.c", "ta_utility.h"] {
        let prefixed = output_dir.join(name.replacen("ta_", "my_", 1));
        let output = output_dir.join(name);
        if output.exists() || prefixed.exists() {
            continue;
        }
        let contents = std::fs::read(dependency_dir.join(name))?;
        crate::emit::write_if_changed(&output, contents)?;
    }
    Ok(())
}

fn rewrite_custom_cmake(root: &Path, funcs: &[FuncDef], prefix: &str) -> io::Result<()> {
    let path = root.join("CMakeLists.txt");
    if !path.exists() {
        return Ok(());
    }
    let original = std::fs::read_to_string(&path)?;
    let mut rewritten = original.clone();
    for suffix in HEADER_SUFFIXES {
        rewritten = rewritten.replace(
            &format!("include/ta_{suffix}.h"),
            &format!("include/{}", render_prefixed_include(prefix, suffix)),
        );
    }
    for (from, to) in source_file_names(funcs, prefix) {
        rewritten = rewritten.replace(&from, &to);
    }

    const SOURCE_MARKER: &str = "# [ta_codegen begin LIB_SOURCES]";
    const OLD_INCLUDE_BLOCK: &str = "if(TA_CODEGEN_DEPENDENCY_ROOT_DIR)\n\
        \x20   include_directories(BEFORE \"${TA_CODEGEN_DEPENDENCY_ROOT_DIR}/include\")\n\
        endif()\n\n";
    const INCLUDE_BLOCK: &str = "if(TA_CODEGEN_DEPENDENCY_ROOT_DIR)\n\
        \x20   include_directories(BEFORE\n\
        \x20       \"${TA_CODEGEN_DEPENDENCY_ROOT_DIR}/include\"\n\
        \x20       \"${TA_CODEGEN_DEPENDENCY_ROOT_DIR}/src/ta_func\"\n\
        \x20   )\n\
        endif()\n\n";
    if rewritten.contains(OLD_INCLUDE_BLOCK) {
        rewritten = rewritten.replace(OLD_INCLUDE_BLOCK, INCLUDE_BLOCK);
    } else if !rewritten.contains("TA_CODEGEN_DEPENDENCY_ROOT_DIR") {
        if let Some(marker) = rewritten.find(SOURCE_MARKER) {
            rewritten.insert_str(marker, INCLUDE_BLOCK);
        }
    }
    if rewritten != original {
        crate::emit::write_if_changed(&path, &rewritten)?;
    }
    Ok(())
}

fn rewrite_custom_makefile(root: &Path, funcs: &[FuncDef], prefix: &str) -> io::Result<()> {
    let path = root.join("src/ta_func/Makefile.am");
    if !path.exists() {
        return Ok(());
    }
    let original = std::fs::read_to_string(&path)?;
    let mut rewritten = original.clone();
    for (from, to) in source_file_names(funcs, prefix) {
        rewritten = rewritten.replace(&from, &to);
    }
    if rewritten != original {
        crate::emit::write_if_changed(&path, &rewritten)?;
    }
    Ok(())
}

pub fn generate_prefixed_c_headers(
    root: &Path,
    funcs: &[FuncDef],
    prefix: &str,
    dependency_root: Option<&Path>,
) -> io::Result<()> {
    if let Some(dependency_root) = dependency_root {
        copy_dependency_utility(root, dependency_root)?;
    }
    write_dependency_overlays(root, funcs, prefix)?;
    rewrite_generated_c_tree(root, funcs, prefix)?;
    rewrite_custom_cmake(root, funcs, prefix)?;
    rewrite_custom_makefile(root, funcs, prefix)?;
    rename_generated_source_files(root, funcs, prefix)?;
    if dependency_root.is_some() {
        let private_header = root.join("src/ta_func").join(format!(
            "{}_func_stream_private.h",
            prefix.to_ascii_lowercase()
        ));
        let mut contents = std::fs::read_to_string(&private_header)?;
        contents.push_str("\n#include <ta_func_stream_private.h>\n");
        crate::emit::write_if_changed(&private_header, &contents)?;
    }
    let stale_stream_header = root.join("src/ta_func/ta_func_stream_private.h");
    if stale_stream_header.exists() {
        std::fs::remove_file(stale_stream_header)?;
    }
    if dependency_root.is_some() {
        remove_dependency_headers(root)?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::{
        copy_dependency_utility, prefix_abstract_identifiers, prefix_local_identifiers,
        prefixed_abstract_api, render_prefixed_guard, render_prefixed_include,
        rewrite_generated_c_tree, source_file_names,
    };
    use crate::ir::{FuncDef, Input, ParamType};

    fn func(name: &str) -> FuncDef {
        FuncDef {
            name: name.to_string(),
            group: "Overlap Studies".to_string(),
            description: None,
            hint: None,
            flags: vec![],
            inputs: vec![Input::new("inReal", ParamType::Real)],
            optional_inputs: vec![],
            outputs: vec![],
            lookback: None,
            display_shift: None,
            body: vec![],
            private_body: vec![],
            private_extra_params: vec![],
            private_param_init: vec![],
            has_explicit_private: false,
            opt_outs: vec![],
            header_comments: vec![],
            doc: None,
            streaming: false,
            alternates: vec![],
            resolved_stream_body: None,
        }
    }

    #[test]
    fn prefixes_only_local_function_identifiers_and_header_names() {
        let funcs = [func("ASYM_DT_STDDEV")];
        let input = "TA_ASYM_DT_STDDEV_Lookback(); TA_MA_Lookback(); TA_ASYM_DT_STDDEVX(); const char *s = \"TA_ASYM_DT_STDDEV\";";
        assert_eq!(
            prefix_local_identifiers(input, &funcs, "my"),
            "MY_ASYM_DT_STDDEV_Lookback(); TA_MA_Lookback(); TA_ASYM_DT_STDDEVX(); const char *s = \"TA_ASYM_DT_STDDEV\";"
        );
        assert_eq!(render_prefixed_guard("my", "defs"), "MY_DEFS_H");
        assert_eq!(render_prefixed_include("my", "common"), "my_common.h");
        assert!(source_file_names(&funcs, "my").contains(&(
            "ta_ASYM_DT_STDDEV.c".to_string(),
            "my_ASYM_DT_STDDEV.c".to_string()
        )));
        assert!(source_file_names(&funcs, "my").contains(&(
            "ta_runtime_stream.c".to_string(),
            "my_runtime_stream.c".to_string()
        )));
        assert!(source_file_names(&funcs, "my")
            .contains(&("ta_abstract.c".to_string(), "my_abstract.c".to_string())));
        assert!(source_file_names(&funcs, "my")
            .contains(&("ta_def_ui.h".to_string(), "my_def_ui.h".to_string())));
        assert_eq!(
            prefix_abstract_identifiers("TA_DEF_TableA; ADD_TO_TABLE(FUNC);", &funcs, "my"),
            "MY_DEF_TableA; MY_ADD_TO_TABLE(FUNC);"
        );
        assert_eq!(
            prefix_abstract_identifiers(
                "#define DEF_FUNCTION(name) TA_INFO_##name; TA_##name##_Inputs; TA_DEF_##name\n\
                 DEF_FUNCTION(FUNC); ADD_TO_TABLE(FUNC);",
                &funcs,
                "my"
            ),
            "#define MY_DEF_FUNCTION(name) MY_INFO_##name; MY_##name##_Inputs; MY_DEF_##name\n\
             MY_DEF_FUNCTION(FUNC); MY_ADD_TO_TABLE(FUNC);"
        );
        assert_eq!(
            prefix_abstract_identifiers(
                "TA_GroupId group; TA_GroupString; TA_PerGroupFuncDef; SIZE_GROUP_0",
                &funcs,
                "my"
            ),
            "MY_GroupId group; MY_GroupString; MY_PerGroupFuncDef; MY_SIZE_GROUP_0"
        );
        assert_eq!(
            prefix_local_identifiers("TA_##SET", &funcs, "my"),
            "TA_##SET"
        );
        assert_eq!(
            prefix_abstract_identifiers(
                "TA_GroupTableAlloc(); TA_GroupTableFree(); TA_FuncTableAlloc(); \
                 TA_FuncTableFree(); TA_ForEachFunc(); \
                 TA_GetFuncHandle(); TA_GetFuncInfo(); TA_GetFuncAttributes(); \
                 TA_GetInputParameterInfo(); TA_GetOptInputParameterInfo(); \
                 TA_GetOutputParameterInfo(); TA_ParamHolderAlloc(); TA_ParamHolderFree(); \
                 TA_SetInputParamIntegerPtr(); TA_SetInputParamRealPtr(); \
                 TA_SetInputParamPricePtr(); TA_SetOptInputParamInteger(); \
                 TA_SetOptInputParamReal(); TA_SetOutputParamIntegerPtr(); \
                 TA_SetOutputParamRealPtr(); TA_GetLookback(); TA_GetDisplayShift(); \
                 TA_CallFunc(); TA_FunctionDescriptionXML(); \
                 TA_FuncDef item; TA_MA_TypeList; TA_MA_TypeDataPair;",
                &funcs,
                "my"
            ),
            "MY_GroupTableAlloc(); MY_GroupTableFree(); MY_FuncTableAlloc(); \
             MY_FuncTableFree(); MY_ForEachFunc(); \
             MY_GetFuncHandle(); MY_GetFuncInfo(); MY_GetFuncAttributes(); \
             MY_GetInputParameterInfo(); MY_GetOptInputParameterInfo(); \
             MY_GetOutputParameterInfo(); MY_ParamHolderAlloc(); MY_ParamHolderFree(); \
             MY_SetInputParamIntegerPtr(); MY_SetInputParamRealPtr(); \
             MY_SetInputParamPricePtr(); MY_SetOptInputParamInteger(); \
             MY_SetOptInputParamReal(); MY_SetOutputParamIntegerPtr(); \
             MY_SetOutputParamRealPtr(); MY_GetLookback(); MY_GetDisplayShift(); \
             MY_CallFunc(); MY_FunctionDescriptionXML(); \
             MY_FuncDef item; MY_MA_TypeList; MY_MA_TypeDataPair;"
        );
        let public_api = prefixed_abstract_api("my");
        assert!(public_api.contains("MY_GroupTableAlloc"));
        assert!(public_api.contains("MY_ForEachFunc"));
        assert!(public_api.contains("MY_FunctionDescriptionXML"));
    }

    #[test]
    fn scopes_abstract_macro_prefixing_away_from_dependency_helpers() {
        let unique = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let temp = std::env::temp_dir().join(format!(
            "ta-codegen-prefix-abstract-{}-{unique}",
            std::process::id()
        ));
        let abstract_dir = temp.join("src/ta_abstract");
        let func_dir = temp.join("src/ta_func");
        std::fs::create_dir_all(&abstract_dir).unwrap();
        std::fs::create_dir_all(&func_dir).unwrap();
        let abstract_header = abstract_dir.join("prefix_test.h");
        let utility_header = func_dir.join("my_utility.h");
        std::fs::write(
            &abstract_header,
            "#define DEF_FUNCTION(name) TA_##name; TA_DEF_##name\n",
        )
        .unwrap();
        std::fs::write(
            &utility_header,
            "#define TA_CANDLERANGETYPE(SET) TA_##SET\n",
        )
        .unwrap();

        rewrite_generated_c_tree(&temp, &[func("ASYM_DT_STDDEV")], "my").unwrap();

        assert_eq!(
            std::fs::read_to_string(abstract_header).unwrap(),
            "#define MY_DEF_FUNCTION(name) MY_##name; MY_DEF_##name\n"
        );
        assert_eq!(
            std::fs::read_to_string(utility_header).unwrap(),
            "#define TA_CANDLERANGETYPE(SET) TA_##SET\n"
        );
        std::fs::remove_dir_all(temp).unwrap();
    }

    #[test]
    fn copies_missing_utility_sources_from_the_dependency_root() {
        let unique = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let temp = std::env::temp_dir().join(format!(
            "ta-codegen-prefix-utility-{}-{unique}",
            std::process::id()
        ));
        let dependency_dir = temp.join("dependency/src/ta_func");
        let project_dir = temp.join("project/src/ta_func");
        std::fs::create_dir_all(&dependency_dir).unwrap();
        std::fs::create_dir_all(&project_dir).unwrap();
        std::fs::write(dependency_dir.join("ta_utility.c"), "dependency source").unwrap();
        std::fs::write(dependency_dir.join("ta_utility.h"), "dependency header").unwrap();

        copy_dependency_utility(&temp.join("project"), &temp.join("dependency")).unwrap();

        assert_eq!(
            std::fs::read_to_string(project_dir.join("ta_utility.c")).unwrap(),
            "dependency source"
        );
        assert_eq!(
            std::fs::read_to_string(project_dir.join("ta_utility.h")).unwrap(),
            "dependency header"
        );
        std::fs::remove_dir_all(temp).unwrap();
    }

    #[test]
    fn preserves_an_existing_prefixed_utility_header() {
        let unique = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let temp = std::env::temp_dir().join(format!(
            "ta-codegen-prefix-utility-existing-{}-{unique}",
            std::process::id()
        ));
        let dependency_dir = temp.join("dependency/src/ta_func");
        let project_dir = temp.join("project/src/ta_func");
        std::fs::create_dir_all(&dependency_dir).unwrap();
        std::fs::create_dir_all(&project_dir).unwrap();
        std::fs::write(dependency_dir.join("ta_utility.c"), "dependency source").unwrap();
        std::fs::write(dependency_dir.join("ta_utility.h"), "dependency header").unwrap();
        std::fs::write(project_dir.join("my_utility.h"), "project header").unwrap();

        copy_dependency_utility(&temp.join("project"), &temp.join("dependency")).unwrap();

        assert_eq!(
            std::fs::read_to_string(project_dir.join("my_utility.h")).unwrap(),
            "project header"
        );
        assert!(!project_dir.join("ta_utility.h").exists());
        std::fs::remove_dir_all(temp).unwrap();
    }
}
