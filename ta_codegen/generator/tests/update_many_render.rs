#[allow(dead_code)]
#[path = "all/common/mod.rs"]
mod common;

use ta_codegen_lib::backends;

#[test]
fn update_many_is_rendered_by_every_stream_backend() {
    let (func, enums) = common::load_indicator("sma");
    assert!(func.streaming);

    let registry = common::make_registry();
    let helpers = common::make_helpers();

    let c = backends::c::generate(&func, &enums, registry, helpers);
    assert!(c.contains("TA_SMA_UpdateMany( TA_SMA_Stream *stream"));

    let rust = backends::rust_lang::generate(&func, &enums, registry, helpers);
    assert!(rust.contains(
        "pub fn update_many(&mut self, inReal: &[f64], outReal: &mut [f64]) -> Result<(), RetCode>"
    ));

    let java = backends::java::generate(&func, &enums, registry, helpers);
    assert!(java.contains("public void updateMany( double[] inReal, double[] outReal )"));

    let csharp = backends::csharp::generate(&func, &enums, registry, helpers);
    assert!(csharp.contains("public void UpdateMany( double[] inReal, double[] outReal )"));

    let ts = backends::ts::generate(&func, &enums, registry, helpers);
    assert!(ts.contains("updateMany(inReal: Float64Array, outReal: Float64Array): void"));

    let go = backends::go::generate(&func, &enums, registry, helpers);
    assert!(go.contains("// UpdateMany commits consecutive bars from slices."));
    assert!(
        go.contains("func (sp *SMAStream) UpdateMany(inReal []float64, outReal []float64) error")
    );
}
