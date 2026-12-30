/* Lets the Node tests call drip.c. Reads: command, a, b, 320 f64. Answers: 320 f64. */
#include <stdint.h>
#include <stdio.h>
void drip_init(double *state, uint32_t seed, uint32_t wait);
void drip_step(double *state, uint32_t held);
int main(int argc, char **argv) {
    if (argc < 3) return 2;
    FILE *in = fopen(argv[1], "rb"), *out = fopen(argv[2], "wb");
    if (!in || !out) return 2;
    uint32_t h[3]; double s[320];
    while (fread(h, 4, 3, in) == 3 && fread(s, 8, 320, in) == 320) {
        if (h[0] == 0) drip_init(s, h[1], h[2]); else drip_step(s, h[1]);
        fwrite(s, 8, 320, out); fflush(out);
    }
    return 0;
}
