// すべての矩形をライトマップ座標で描く。余白は端の画素と同じ光を計算する。
export const vertexShader = /* glsl */`
  attribute vec3 origin, edge;
  attribute vec4 shape;
  attribute vec4 rect;
  attribute vec2 texel;
  flat varying vec3 base;
  flat varying vec3 axisNormal, edgeB;
  flat varying vec4 surface;
  flat varying vec4 bounds;
  flat varying vec2 scaleUV;
  void main() {
    base = origin;
    axisNormal = normal;
    edgeB = edge;
    surface = shape;
    bounds = rect;
    scaleUV = texel;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`

export const fragmentShader = /* glsl */`
  flat varying vec3 base;
  flat varying vec3 axisNormal, edgeB;
  flat varying vec4 surface;
  flat varying vec4 bounds;
  flat varying vec2 scaleUV;
  uniform vec4 boxMin[BOX_CAPACITY], boxMax[BOX_CAPACITY];
  uniform vec4 lampPosition[LIGHT_CAPACITY], lampAxis[LIGHT_CAPACITY];
  uniform vec3 lampPower[LIGHT_CAPACITY];
  uniform int boxCount, lightCount;
  uniform vec3 sun, sunlight, rays[16];
  uniform vec4 offsets;

  // CPU版と同じ線分対AABB判定。AOだけ最近接距離が必要。
  float traceBoxes(vec3 p, vec3 d, bool nearest) {
    vec3 inv = 1.0 / mix(d, vec3(1e-12), equal(d, vec3(0.0)));
    float hit = 1.0;
    for (int i = 0; i < boxCount; ++i) {
      vec4 mn = boxMin[i], mx = boxMax[i];
      vec3 a = (mn.xyz - p) * inv;
      vec3 b = (mx.xyz - p) * inv;
      vec3 lo = min(a,b), hi = max(a,b);
      float enter = max(max(lo.x, lo.y), max(lo.z, 0.0));
      float leave = min(min(hi.x, hi.y), min(hi.z, hit));
      if (enter <= leave) {
        #if ROUND_BLOCKERS
        if (mn.w != 0.0) {
          vec3 q = p + enter*d - (mn.xyz + mx.xyz)*0.5;
          float A, B, C;
          if (mn.w < 0.0) {
            vec3 scale = 2.0 / (mx.xyz - mn.xyz);
            vec3 v = d*scale;
            q *= scale;
            A = dot(v,v);
            B = dot(q,v);
            C = dot(q,q)-1.0;
          } else {
            float slope = (mx.w-mn.w)/(mx.y-mn.y);
            float r = 0.5*(mx.w+mn.w)+slope*q.y, dr = slope*d.y;
            A = dot(d.xz,d.xz)-dr*dr;
            B = dot(q.xz,d.xz)-r*dr;
            C = dot(q.xz,q.xz)-r*r;
          }
          if (C > 0.0) {
            float disc = B*B-A*C;
            if (disc < 0.0) continue;
            float denom = sqrt(disc)-B;
            if (denom <= 0.0) continue;
            enter += C/denom;
            if (enter > leave) continue;
          }
        }
        #endif
        hit = enter;
        if (!nearest && hit < 1.0) break;
      }
    }
    return hit;
  }

  void main() {
    vec3 N = axisNormal;
    vec3 U = abs(N.zxy), V = abs(N.yzx);
    vec2 xy = clamp(gl_FragCoord.xy - bounds.xy, vec2(0.5), bounds.zw - 0.5);
    vec3 du = U * scaleUV.x, dv = V * scaleUV.y;
    vec3 p = base + xy.x * du + xy.y * dv;

    // 小物のUVは端の画素中心まで。周の継ぎ目と球の極では同じ法線と接線を使う。
    if (surface.w > 0.0) {
      vec2 ab = (xy - 0.5) / (bounds.zw - 1.0);
      if (surface.w <= 2.0) {
        float angle = ab.x >= 1.0 ? 0.0 : ab.x * 6.28318530718;
        float x = sin(angle), z = cos(angle);
        U = vec3(z,0.0,-x);
        if (surface.w == 1.0) {
          float lat = (ab.y - 0.5) * 3.14159265359;
          bool pole = ab.y <= 0.0 || ab.y >= 1.0;
          float r = pole ? 0.0 : cos(lat);
          vec3 dir = vec3(x*r, sin(lat), z*r);
          p = base + dir * surface.xyz;
          N = normalize(dir / surface.xyz);
          U = pole ? vec3(1,0,0) : normalize(U * surface.xyz);
        } else {
          float r = mix(surface.x, surface.z, ab.y);
          p = base + vec3(x*r, ab.y*surface.y, z*r);
          N = normalize(vec3(x,(surface.x-surface.z)/surface.y,z));
        }
      } else {
        if (surface.w == 4.0) ab /= max(1.0, ab.x+ab.y);
        p = base + ab.x*surface.xyz + ab.y*edgeB;
        U = normalize(surface.xyz);
        N = normalize(cross(U,edgeB));
      }
      V = cross(N,U);
      p += N * 0.002;
    }

    float visibility = 0.0;
    for (int i = 0; i < 16; ++i) {
      vec3 r = rays[i];
      visibility += traceBoxes(p, r.x * U + r.y * V + r.z * N, true);
    }
    vec3 rgb = vec3(0.31, 0.29, 0.255) * (0.17 + 0.83 * visibility / 16.0);
    rgb *= 1.0 + 0.25 * max(0.0, -N.y);

    float cosine = dot(N, sun) / 1000.0;
    if (cosine > 0.0 && surface.w > 0.0) {
      if (traceBoxes(p, sun, false) == 1.0) rgb += sunlight * cosine;
    } else if (cosine > 0.0) {
      for (int k = 0; k < 4; ++k) {
        vec3 q = p + ((float(k) - 1.5) * du + (offsets[k] - 1.5) * dv) * 0.25;
        if (traceBoxes(q, sun, false) == 1.0) rgb += sunlight * (cosine * 0.25);
      }
    }
    for (int i = 0; i < lightCount; ++i) {
      vec3 d = lampPosition[i].xyz - p;
      float facing = dot(N, d);
      if (facing <= 0.0 || (lampPosition[i].w > 0.0 && d.y <= 0.0)) continue;
      float dist2 = dot(d,d);
      float dist = sqrt(dist2);
      float weight = facing / (dist * (1.0 + dist2));
      vec4 axis = lampAxis[i];
      if (axis.w >= -1.0) {
        float c = -dot(axis.xyz, d) / dist;
        if (c <= axis.w) continue;
        weight *= smoothstep(axis.w, mix(axis.w, 1.0, 0.85), c);
      }
      if (traceBoxes(p, d, false) == 1.0) rgb += weight * lampPower[i];
    }
    gl_FragColor = vec4(rgb / LIGHT_RANGE, 1.0);
  }
`
