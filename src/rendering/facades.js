// Draw period facades, roofs and road surfaces procedurally using metric coordinates.

export const GLSL_FACADES = /* glsl */ `
// Sine-free hash after Dave Hoskins.
float hashF(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float rumoreF(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  float a = hashF(i), b = hashF(i + vec2(1.0, 0.0)), c = hashF(i + vec2(0.0, 1.0)), d = hashF(i + vec2(1.0, 1.0));
  vec2 s = f * f * (3.0 - 2.0 * f);
  return mix(mix(a, b, s.x), mix(c, d, s.x), s.y);
}
// Return coverage of a centred rectangle with antialiased edges.
float rettF(vec2 p, vec2 m, vec2 aa) {
  vec2 s = 1.0 - smoothstep(-aa, aa, abs(p) - m);
  return s.x * s.y;
}

/** Facade coordinates run along the wall and up from the ground in metres. Compute derivatives before branching. */
vec3 facciataF(vec3 muro, float u, float y, float h, vec2 der, vec4 par, float tipo, float mattone, float persiane, float arcate) {
  float zoccolo = mix(0.78, 1.0, smoothstep(0.0, 1.0, y));
  vec3 lontano = muro * (mattone > 0.5 ? 0.95 : 0.93) * zoccolo;
  float dett = 1.0 - smoothstep(0.12, 0.45, max(der.x, der.y));
  if (dett < 0.01) return lontano;
  vec2 aa = max(der, vec2(0.002)) * 1.3;
  vec3 col = muro;
  if (mattone > 0.5) {
    // Stagger brick courses and mortar joints.
    float corso = floor(y / 0.32);
    float uu = u / 0.9 + mod(corso, 2.0) * 0.5;
    float giunto = max(1.0 - smoothstep(0.0, aa.y * 3.0 + 0.02, abs(fract(y / 0.32) - 0.5) * 0.32 - 0.13),
                       1.0 - smoothstep(0.0, aa.x * 3.0 + 0.02, abs(fract(uu) - 0.5) * 0.9 - 0.42));
    float tono = 0.9 + 0.2 * hashF(vec2(floor(uu), corso));
    col = col * tono * mix(1.0, 0.78, giunto);
  } else {
    col *= 0.94 + 0.1 * rumoreF(vec2(u, y) * 0.35);
  }
  col *= zoccolo;
  float cornice = rettF(vec2(0.0, y - (h - 0.3)), vec2(1e5, 0.28), aa);
  col = mix(col, muro * 1.15, cornice);
  vec3 vetro = vec3(0.17, 0.2, 0.24) + 0.08 * smoothstep(0.0, 1.0, fract(y / par.x));
  if (tipo > 1.5 && tipo < 2.5) {
    // Glazing has mullions every 1.5 m and a horizontal division at each floor.
    float montante = 1.0 - rettF(vec2(fract(u / 1.5) - 0.5, 0.0), vec2(0.46, 1e5), vec2(aa.x / 1.5));
    float solaio = rettF(vec2(0.0, fract(y / par.x) * par.x - 0.15), vec2(1e5, 0.15), aa);
    vec3 v = mix(vec3(0.36, 0.44, 0.5), vec3(0.55, 0.62, 0.68), smoothstep(0.0, h, y));
    vec3 c = mix(v, vec3(0.75, 0.76, 0.76), max(montante * 0.6, solaio));
    float vetrata = step(0.4, y) * step(y, h - 0.5);
    return mix(lontano, mix(col, c, vetrata), dett);
  }
  if (tipo > 2.5) {
    // A row of arched church windows.
    float cx = (fract(u / par.y) - 0.5) * par.y;
    float cy = y - h * 0.55;
    float fin = rettF(vec2(cx, cy), vec2(par.z * 0.5, par.w * 0.5), aa);
    float arco = 1.0 - smoothstep(par.z * 0.5 - aa.x, par.z * 0.5 + aa.x, length(vec2(cx, cy - par.w * 0.5)));
    fin = max(fin, arco * step(cy, par.w * 0.5 + par.z * 0.5)) * step(0.05, par.w);
    return mix(lontano, mix(col, vetro, fin), dett);
  }
  // Ground-floor arcades for porticoes and monumental corridors.
  if (arcate > 0.5 && y < arcate) {
    float passoA = arcate * 1.1;
    float cx = (fract(u / passoA) - 0.5) * passoA;
    float luce = arcate * 0.36;
    float vano = rettF(vec2(cx, y - arcate * 0.4), vec2(luce, arcate * 0.4), aa);
    float arco = 1.0 - smoothstep(luce - aa.x, luce + aa.x, length(vec2(cx, y - arcate * 0.8)));
    col = mix(col, vec3(0.14, 0.12, 0.11), max(vano, arco * step(arcate * 0.8, y)));
  }
  // Put windows below the cornice on each floor.
  float piano = par.x;
  float base = arcate > 0.5 ? arcate + 0.6 : 0.0;
  float k = floor((y - base) / piano);
  float fondo = base + k * piano + (k < 0.5 && base < 0.1 ? 1.1 : 0.9);
  float cy = y - (fondo + par.w * 0.5);
  float ammessa = step(0.0, k) * step(fondo + par.w, h - 0.7) * step(0.05, par.w);
  float cx = (fract(u / par.y) - 0.5) * par.y;
  float fin = rettF(vec2(cx, cy), vec2(par.z * 0.5, par.w * 0.5), aa) * ammessa;
  float cornic = rettF(vec2(cx, cy), vec2(par.z * 0.5 + 0.12, par.w * 0.5 + 0.12), aa) * ammessa - fin;
  float pers = persiane * ammessa * rettF(vec2(abs(cx) - par.z * 0.78, cy), vec2(par.z * 0.25, par.w * 0.5), aa);
  float balcone = tipo > 0.5 ? rettF(vec2(0.0, fract((y - base) / piano) * piano - 0.12), vec2(1e5, 0.12), aa) * step(piano, y) : 0.0;
  col = mix(col, muro * 1.18, cornic);
  col = mix(col, vec3(0.27, 0.38, 0.29), pers);
  col = mix(col, vetro, fin);
  col = mix(col, muro * 1.2, balcone * 0.8);
  return mix(lontano, col, dett);
}

/** Use the ridge direction, roof pitch and screen derivatives to resolve tile detail in plan. */
vec3 tettoF(vec2 p, float asse, float lato, float coppi, float variante, float ds) {
  vec3 col;
  if (coppi > 0.5) {
    col = mix(vec3(0.69, 0.41, 0.29), vec3(0.58, 0.34, 0.25), variante);
    float dett = 1.0 - smoothstep(0.08, 0.3, ds);
    if (dett > 0.01) {
      float s = dot(p, vec2(cos(asse), sin(asse)));
      float file = 0.5 + 0.5 * cos(s * 14.96);
      col *= mix(0.95, 0.86 + 0.14 * file, dett);
    } else {
      col *= 0.95;
    }
    col *= 0.86 + 0.22 * rumoreF(p * 0.3);
    // Light the two roof slopes differently to show the ridge from above.
    col *= lato > 0.0 ? 0.86 : 1.0;
  } else {
    col = mix(vec3(0.66, 0.65, 0.62), vec3(0.58, 0.58, 0.57), variante);
    col *= 0.9 + 0.14 * rumoreF(p * 0.6);
  }
  return col;
}

/** Shade the road in local longitudinal and transverse metres using its construction year and the displayed year. */
vec3 stradaF(vec2 p, float lungo, float traverso, float mezza, float annoStrada, float anno, vec2 der) {
  float principale = step(4.5, mezza);
  float storica = step(annoStrada, 1852.0);
  float inizio = principale > 0.5 ? 1560.0 : 1680.0;
  float sel = storica * smoothstep(inizio, inizio + 60.0, anno);
  float asf = smoothstep(1925.0 + (1.0 - principale) * 15.0, 1950.0 + (1.0 - principale) * 15.0, anno);
  float bianca = step(1700.0, anno) * (1.0 - storica);
  float dett = 1.0 - smoothstep(0.05, 0.25, max(der.x, der.y));
  float macchia = rumoreF(p * 0.45);
  // Use the average surface colours at long distances.
  vec3 terra = mix(vec3(0.74, 0.64, 0.49), vec3(0.8, 0.76, 0.68), bianca) * (0.86 + 0.22 * macchia);
  vec3 selciato = vec3(0.6, 0.57, 0.52);
  vec3 asfalto = vec3(0.34, 0.34, 0.35) * (0.92 + 0.12 * macchia);
  if (dett > 0.01) {
    if (sel > 0.0 && asf < 1.0) {
      float fila = floor(traverso / 0.34);
      float pietra = lungo / 0.55 + mod(fila, 2.0) * 0.5;
      float giunto = max(1.0 - smoothstep(0.0, 0.05, abs(fract(traverso / 0.34) - 0.5) * 0.34 - 0.14),
                         1.0 - smoothstep(0.0, 0.05, abs(fract(pietra) - 0.5) * 0.55 - 0.24));
      vec3 pietre = selciato * (0.88 + 0.2 * hashF(vec2(floor(pietra), fila))) * mix(1.0, 0.75, giunto);
      selciato = mix(selciato, pietre, dett);
    }
    if (sel < 1.0 && asf < 1.0) {
      float solchi = exp(-pow((abs(traverso) - mezza * 0.38) * 3.0, 2.0)) * step(2.0, mezza);
      terra *= 1.0 - 0.12 * solchi * dett;
    }
    if (asf > 0.0) {
      float mezzeria = principale * rettF(vec2(fract(lungo / 6.0) - 0.25, traverso), vec2(0.25, 0.07), vec2(0.03));
      asfalto = mix(asfalto, vec3(0.86, 0.85, 0.8), mezzeria * dett);
    }
  }
  float marciapiede = step(3.5, mezza) * smoothstep(mezza - 2.2, mezza - 2.0, abs(traverso));
  asfalto = mix(asfalto, vec3(0.67, 0.65, 0.61), marciapiede);
  return mix(mix(terra, selciato, sel), asfalto, asf);
}
`;

/** GLSL wall colours and window proportions by era for the urban fabric. */
export const GLSL_ERAS = /* glsl */ `
vec3 muroEpoca(float a, float v) {
  float i = floor(v * 5.0);
  if (a < 476.0) return i < 2.0 ? vec3(0.8, 0.66, 0.52) : i < 4.0 ? vec3(0.86, 0.78, 0.64) : vec3(0.74, 0.5, 0.38);
  if (a < 1450.0) return i < 2.0 ? vec3(0.72, 0.47, 0.35) : i < 4.0 ? vec3(0.8, 0.72, 0.6) : vec3(0.84, 0.76, 0.62);
  if (a < 1919.0) {
    if (i < 1.0) return vec3(0.89, 0.76, 0.52);
    if (i < 2.0) return vec3(0.86, 0.69, 0.6);
    if (i < 3.0) return vec3(0.83, 0.64, 0.42);
    if (i < 4.0) return vec3(0.91, 0.87, 0.77);
    return vec3(0.76, 0.5, 0.39);
  }
  if (a < 1946.0) return i < 2.0 ? vec3(0.9, 0.86, 0.76) : i < 4.0 ? vec3(0.87, 0.78, 0.6) : vec3(0.74, 0.52, 0.42);
  if (a < 1991.0) return i < 2.0 ? vec3(0.86, 0.83, 0.74) : i < 4.0 ? vec3(0.79, 0.78, 0.75) : vec3(0.72, 0.53, 0.43);
  return i < 2.0 ? vec3(0.92, 0.91, 0.88) : i < 4.0 ? vec3(0.83, 0.83, 0.81) : vec3(0.87, 0.8, 0.66);
}
// Floor height, bay spacing, window width and window height.
vec4 finestreEpoca(float a) {
  if (a < 1450.0) return vec4(4.2, 4.8, 0.85, 1.3);
  if (a < 1919.0) return vec4(3.9, 3.6, 1.1, 2.1);
  if (a < 1946.0) return vec4(3.4, 3.5, 1.3, 1.8);
  if (a < 1991.0) return vec4(3.0, 3.8, 2.2, 1.45);
  return vec4(3.0, 3.4, 1.9, 1.7);
}
float tipoEpoca(float a, float v) {
  if (a < 1946.0) return 0.0;
  if (a < 1991.0) return 1.0;
  return v < 0.25 ? 2.0 : 1.0;
}
`;
