#!/usr/bin/env bash
# Build and stage the pinned Linux NeMo-Speech.cpp runtime and its private shared libraries.
set -euo pipefail
cd "$(dirname "$0")/.."

runtime_revision=4c101bc7113f49101a3e11d2c994c519f41939f6
sentencepiece_revision=17d7580d6407802f85855d2cc9190634e2c95624
vulkan_headers_revision=e3b1eec08173d6b825cd3ac88c885a63b621504a
spirv_headers_revision=cb42dec3830d3ac67fa449ecdc0c0f73d5e74498

if [[ "$(uname -s)" != Linux ]]; then
  echo 'This script packages the native NeMo speech runtime for Linux.' >&2
  exit 1
fi

backend="${CONCORD_NEMO_BACKEND:-vulkan}"
case "$backend" in
  cpu|vulkan) ;;
  *) echo "CONCORD_NEMO_BACKEND must be cpu or vulkan (got: $backend)" >&2; exit 2 ;;
esac

jobs="${CONCORD_BUILD_JOBS:-$(nproc 2>/dev/null || echo 4)}"
if [[ -n "${CONCORD_NEMO_CACHE:-}" ]]; then
  cache_dir="$CONCORD_NEMO_CACHE"
elif [[ -n "${CONCORD_LAB_CACHE:-}" ]]; then
  cache_dir="$CONCORD_LAB_CACHE"
elif [[ -d "$HOME/.cache/concord-diarization-lab/NeMo-Speech.cpp" ]]; then
  cache_dir="$HOME/.cache/concord-diarization-lab"
else
  cache_dir="$PWD/build/nemo-cache"
fi

mkdir -p "$cache_dir"
runtime_source="$cache_dir/NeMo-Speech.cpp"
runtime_build="$runtime_source/build-asr-lab"

checkout_pinned() {
  local repo="$1" dir="$2" rev="$3" no_lfs="${4:-0}"
  if [[ ! -d "$dir/.git" ]]; then
    git clone --filter=blob:none --no-checkout "$repo" "$dir"
  fi
  if ! git -C "$dir" cat-file -e "$rev^{commit}" 2>/dev/null; then
    git -C "$dir" fetch --depth 1 origin "$rev"
  fi
  if [[ "$no_lfs" == 1 ]]; then
    git -C "$dir" -c filter.lfs.process= -c filter.lfs.smudge=cat -c filter.lfs.required=false checkout --detach "$rev"
  else
    git -C "$dir" checkout --detach "$rev"
  fi
}

if [[ ! -x "$runtime_build/bin/nemo-speech" ]]; then
  checkout_pinned "https://github.com/NVIDIA/NeMo-Speech.cpp.git" "$runtime_source" "$runtime_revision" 1
  git -C "$runtime_source" submodule update --init --depth 1 ggml

  if [[ ! -f "$runtime_source/.deps/sentencepiece/lib/libsentencepiece.a" ]]; then
    sp_source="$runtime_source/.deps/sentencepiece-build/source"
    sp_build="$runtime_source/.deps/sentencepiece-build/build"
    sp_prefix="$runtime_source/.deps/sentencepiece"
    checkout_pinned "https://github.com/google/sentencepiece.git" "$sp_source" "$sentencepiece_revision"
    cmake -S "$sp_source" -B "$sp_build" -G Ninja -DCMAKE_BUILD_TYPE=Release \
      -DCMAKE_POLICY_VERSION_MINIMUM=3.5 -DCMAKE_POSITION_INDEPENDENT_CODE=ON \
      -DCMAKE_CXX_FLAGS='-include cstdint' \
      -DSPM_BUILD_TEST=OFF -DSPM_ENABLE_SHARED=OFF -DSPM_ENABLE_TCMALLOC=OFF
    cmake --build "$sp_build" --target sentencepiece-static -j "$jobs"
    install -d "$sp_prefix/lib" "$sp_prefix/include"
    install -m 0644 "$sp_build/src/libsentencepiece.a" "$sp_prefix/lib/libsentencepiece.a"
    install -m 0644 "$sp_source/src/sentencepiece_processor.h" "$sp_prefix/include/sentencepiece_processor.h"
    sp_licenses="$sp_prefix/share/licenses/nemo-speech/third_party/sentencepiece"
    install -Dm0644 "$sp_source/LICENSE" "$sp_licenses/LICENSE"
    for dep in absl darts_clone protobuf-lite; do
      install -Dm0644 "$sp_source/third_party/$dep/LICENSE" "$sp_licenses/$dep-LICENSE"
    done
  fi

  vulkan=OFF
  vulkan_options=()
  if [[ "$backend" == vulkan ]]; then
    vulkan=ON
    vk_headers="$cache_dir/Vulkan-Headers"
    checkout_pinned "https://github.com/KhronosGroup/Vulkan-Headers.git" "$vk_headers" "$vulkan_headers_revision"
    vulkan_options+=("-DVulkan_INCLUDE_DIR=$vk_headers/include")

    spirv_src="$cache_dir/SPIRV-Headers"
    checkout_pinned "https://github.com/KhronosGroup/SPIRV-Headers.git" "$spirv_src" "$spirv_headers_revision"
    cmake -S "$spirv_src" -B "$spirv_src/build-lab" -G Ninja \
      -DCMAKE_INSTALL_PREFIX="$spirv_src/install-lab"
    cmake --install "$spirv_src/build-lab"
    vulkan_options+=("-DCMAKE_PREFIX_PATH=$spirv_src/install-lab")
    vulkan_options+=("-DCMAKE_CXX_STANDARD_INCLUDE_DIRECTORIES=$spirv_src/install-lab/include")
  fi

  cmake -S "$runtime_source" -B "$runtime_build" -G Ninja \
    -DCMAKE_BUILD_TYPE=Release -DNEMO_SPEECH_DEPENDENCY_PREFIX="$runtime_source/.deps" \
    -DCMAKE_CXX_FLAGS='-include cstdint' \
    -DNEMO_SPEECH_BUILD_ASR=ON -DNEMO_SPEECH_BUILD_DIAR=ON \
    -DNEMO_SPEECH_BUILD_TTS=OFF -DNEMO_SPEECH_BUILD_NMT=OFF \
    -DNEMO_SPEECH_BUILD_MIC_CAPTURE=OFF -DNEMO_SPEECH_GGML_PATCHED=OFF \
    -DGGML_VULKAN="$vulkan" "${vulkan_options[@]}"
  cmake --build "$runtime_build" --target nemo-speech -j "$jobs"
fi

if [[ "$(git -C "$runtime_source" rev-parse HEAD)" != "$runtime_revision" ]]; then
  echo 'Native runtime source does not match the tested revision.' >&2
  exit 1
fi

stage=build/binaries/nemo
mkdir -p "$stage/licenses"
cp "$runtime_build/bin/nemo-speech" "$stage/"
cp -a "$runtime_build"/bin/lib*.so* "$stage/"
for lib in "$stage/nemo-speech" "$stage"/lib*.so*; do
  [[ -e "$lib" && ! -L "$lib" ]] && patchelf --set-rpath '$ORIGIN' "$lib"
done
cp "$runtime_source/LICENSE" "$stage/licenses/NeMo-Speech.cpp-LICENSE"
cp "$runtime_source/ggml/LICENSE" "$stage/licenses/ggml-LICENSE"
cp -a "$runtime_source/.deps/sentencepiece/share/licenses/nemo-speech/third_party" "$stage/licenses/"
printf '%s\n' "$runtime_revision" > "$stage/REVISION"

# `nemo-speech doctor --json` exits 1 when compiled with Vulkan on a headless/CPU-only runner,
# while still printing valid JSON reporting the usable CPU backend.
doctor_out="$("$stage/nemo-speech" doctor --json || true)"
printf '%s\n' "$doctor_out"
if [[ -z "$doctor_out" ]] || ! printf '%s' "$doctor_out" | grep -qi '"cpu"'; then
  echo 'Staged nemo-speech binary failed its doctor check.' >&2
  exit 1
fi
