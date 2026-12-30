// Lets the Node tests call drip.rs. Reads: command, a, b, 320 f64. Answers: 320 f64.
mod drip;
use std::{fs::{File, OpenOptions}, io::{Read, Write}};
fn main() {
    let a: Vec<String> = std::env::args().collect();
    let mut i = File::open(&a[1]).unwrap();
    let mut o = OpenOptions::new().write(true).open(&a[2]).unwrap();
    let mut b = [0u8; 12 + 2560];
    let mut s = [0f64; 320];
    while i.read_exact(&mut b).is_ok() {
        let w = |k: usize| u32::from_le_bytes(b[k..k + 4].try_into().unwrap());
        for (k, v) in s.iter_mut().enumerate() { *v = f64::from_le_bytes(b[12 + 8 * k..20 + 8 * k].try_into().unwrap()); }
        if w(0) == 0 { drip::drip_init(&mut s, w(4), w(8)) } else { drip::drip_step(&mut s, w(4)) }
        let mut out = [0u8; 2560];
        for (k, v) in s.iter().enumerate() { out[8 * k..8 * k + 8].copy_from_slice(&v.to_le_bytes()); }
        o.write_all(&out).unwrap();
    }
}
