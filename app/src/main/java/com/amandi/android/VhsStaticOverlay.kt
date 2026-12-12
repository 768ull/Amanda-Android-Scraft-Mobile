package com.amandi.android

import android.content.Context
import android.opengl.GLES20
import android.opengl.GLSurfaceView
import android.os.Handler
import android.os.Looper
import android.util.Log
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.nio.FloatBuffer
import javax.microedition.khronos.egl.EGLConfig
import javax.microedition.khronos.opengles.GL10
import kotlin.math.max
import kotlin.math.min

/**
 * Hardware-accelerated two-pass VHS static renderer.
 *
 * The noise generation and directional horizontal smear are adapted from
 * untodesu/vhs-noise (BSD 2-Clause). The original source and license are
 * retained in third_party/vhs-noise and packaged under assets/third-party-licenses.
 */
class VhsStaticOverlay(context: Context) : GLSurfaceView(context) {
    private val frameHandler = Handler(Looper.getMainLooper())
    private val vhsRenderer = VhsNoiseRenderer()

    private val frameTicker = object : Runnable {
        override fun run() {
            requestRender()
            frameHandler.postDelayed(this, 50L)
        }
    }

    init {
        setEGLContextClientVersion(2)
        preserveEGLContextOnPause = true
        setRenderer(vhsRenderer)
        renderMode = RENDERMODE_WHEN_DIRTY
        setBackgroundColor(0xff280185.toInt())
    }

    override fun onSizeChanged(w: Int, h: Int, oldw: Int, oldh: Int) {
        super.onSizeChanged(w, h, oldw, oldh)
        if (w > 0 && h > 0) {
            // Cap the SurfaceView buffer to 960px wide; SurfaceFlinger scales
            // it to the full display while keeping the correct aspect ratio.
            val bufferWidth = min(w, 960)
            val bufferHeight = max(1, (bufferWidth.toFloat() * h / w).toInt())
            holder.setFixedSize(bufferWidth, bufferHeight)
        }
    }

    override fun onAttachedToWindow() {
        super.onAttachedToWindow()
        frameHandler.removeCallbacks(frameTicker)
        frameHandler.post(frameTicker)
    }

    override fun onDetachedFromWindow() {
        frameHandler.removeCallbacks(frameTicker)
        super.onDetachedFromWindow()
    }

    private class VhsNoiseRenderer : GLSurfaceView.Renderer {
        private var noiseProgram = 0
        private var compositeProgram = 0
        private var framebuffer = 0
        private var noiseTexture = 0
        private var viewWidth = 1
        private var viewHeight = 1
        private var noiseWidth = 1
        private var noiseHeight = 1
        private var startNanos = 0L
        private var framebufferReady = false

        private val vertices: FloatBuffer = ByteBuffer
            .allocateDirect(8 * 4)
            .order(ByteOrder.nativeOrder())
            .asFloatBuffer()
            .apply {
                put(floatArrayOf(
                    -1f, -1f,
                     1f, -1f,
                    -1f,  1f,
                     1f,  1f
                ))
                position(0)
            }

        override fun onSurfaceCreated(gl: GL10?, config: EGLConfig?) {
            GLES20.glDisable(GLES20.GL_DEPTH_TEST)
            GLES20.glDisable(GLES20.GL_CULL_FACE)
            GLES20.glClearColor(40f / 255f, 1f / 255f, 133f / 255f, 1f)
            noiseProgram = createProgram(VERTEX_SHADER, NOISE_FRAGMENT_SHADER)
            compositeProgram = createProgram(VERTEX_SHADER, COMPOSITE_FRAGMENT_SHADER)
            startNanos = System.nanoTime()
            framebufferReady = false
        }

        override fun onSurfaceChanged(gl: GL10?, width: Int, height: Int) {
            viewWidth = max(1, width)
            viewHeight = max(1, height)

            // The surface buffer is capped in VhsStaticOverlay.onSizeChanged().
            // Render the noise pass at half resolution, then scale it smoothly.
            noiseWidth = max(1, viewWidth / 2)
            noiseHeight = max(1, viewHeight / 2)
            createNoiseFramebuffer()
            GLES20.glViewport(0, 0, viewWidth, viewHeight)
        }

        override fun onDrawFrame(gl: GL10?) {
            if (noiseProgram == 0 || compositeProgram == 0 || !framebufferReady) {
                GLES20.glBindFramebuffer(GLES20.GL_FRAMEBUFFER, 0)
                GLES20.glViewport(0, 0, viewWidth, viewHeight)
                GLES20.glClear(GLES20.GL_COLOR_BUFFER_BIT)
                return
            }

            val time = (System.nanoTime() - startNanos) / 1_000_000_000f

            // Pass 1: generate colored analog tape snow into a low-resolution texture.
            GLES20.glBindFramebuffer(GLES20.GL_FRAMEBUFFER, framebuffer)
            GLES20.glViewport(0, 0, noiseWidth, noiseHeight)
            GLES20.glUseProgram(noiseProgram)
            setResolutionAndTime(noiseProgram, noiseWidth, noiseHeight, time)
            drawQuad(noiseProgram)

            // Pass 2: add directional horizontal trails, scanlines, tracking
            // jumps, blue-violet signal tint and short chroma dropouts.
            GLES20.glBindFramebuffer(GLES20.GL_FRAMEBUFFER, 0)
            GLES20.glViewport(0, 0, viewWidth, viewHeight)
            GLES20.glUseProgram(compositeProgram)
            setResolutionAndTime(compositeProgram, viewWidth, viewHeight, time)
            GLES20.glActiveTexture(GLES20.GL_TEXTURE0)
            GLES20.glBindTexture(GLES20.GL_TEXTURE_2D, noiseTexture)
            val sampler = GLES20.glGetUniformLocation(compositeProgram, "uNoise")
            if (sampler >= 0) GLES20.glUniform1i(sampler, 0)
            drawQuad(compositeProgram)
        }

        private fun setResolutionAndTime(program: Int, width: Int, height: Int, time: Float) {
            val resolution = GLES20.glGetUniformLocation(program, "uResolution")
            if (resolution >= 0) GLES20.glUniform2f(resolution, width.toFloat(), height.toFloat())
            val timer = GLES20.glGetUniformLocation(program, "uTime")
            if (timer >= 0) GLES20.glUniform1f(timer, time)
        }

        private fun drawQuad(program: Int) {
            val position = GLES20.glGetAttribLocation(program, "aPosition")
            if (position < 0) return
            vertices.position(0)
            GLES20.glEnableVertexAttribArray(position)
            GLES20.glVertexAttribPointer(position, 2, GLES20.GL_FLOAT, false, 0, vertices)
            GLES20.glDrawArrays(GLES20.GL_TRIANGLE_STRIP, 0, 4)
            GLES20.glDisableVertexAttribArray(position)
        }

        private fun createNoiseFramebuffer() {
            if (noiseTexture != 0) {
                GLES20.glDeleteTextures(1, intArrayOf(noiseTexture), 0)
                noiseTexture = 0
            }
            if (framebuffer != 0) {
                GLES20.glDeleteFramebuffers(1, intArrayOf(framebuffer), 0)
                framebuffer = 0
            }

            val textureIds = IntArray(1)
            GLES20.glGenTextures(1, textureIds, 0)
            noiseTexture = textureIds[0]
            GLES20.glBindTexture(GLES20.GL_TEXTURE_2D, noiseTexture)
            GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_MIN_FILTER, GLES20.GL_LINEAR)
            GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_MAG_FILTER, GLES20.GL_LINEAR)
            GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_WRAP_S, GLES20.GL_CLAMP_TO_EDGE)
            GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_WRAP_T, GLES20.GL_CLAMP_TO_EDGE)
            GLES20.glTexImage2D(
                GLES20.GL_TEXTURE_2D, 0, GLES20.GL_RGBA, noiseWidth, noiseHeight,
                0, GLES20.GL_RGBA, GLES20.GL_UNSIGNED_BYTE, null
            )

            val framebufferIds = IntArray(1)
            GLES20.glGenFramebuffers(1, framebufferIds, 0)
            framebuffer = framebufferIds[0]
            GLES20.glBindFramebuffer(GLES20.GL_FRAMEBUFFER, framebuffer)
            GLES20.glFramebufferTexture2D(
                GLES20.GL_FRAMEBUFFER,
                GLES20.GL_COLOR_ATTACHMENT0,
                GLES20.GL_TEXTURE_2D,
                noiseTexture,
                0
            )
            val status = GLES20.glCheckFramebufferStatus(GLES20.GL_FRAMEBUFFER)
            framebufferReady = status == GLES20.GL_FRAMEBUFFER_COMPLETE
            if (!framebufferReady) {
                Log.e(TAG, "VHS noise framebuffer incomplete: 0x" + status.toString(16))
            }
            GLES20.glBindFramebuffer(GLES20.GL_FRAMEBUFFER, 0)
        }

        private fun createProgram(vertexSource: String, fragmentSource: String): Int {
            val vertex = compileShader(GLES20.GL_VERTEX_SHADER, vertexSource)
            val fragment = compileShader(GLES20.GL_FRAGMENT_SHADER, fragmentSource)
            if (vertex == 0 || fragment == 0) return 0

            val program = GLES20.glCreateProgram()
            GLES20.glAttachShader(program, vertex)
            GLES20.glAttachShader(program, fragment)
            GLES20.glLinkProgram(program)
            val status = IntArray(1)
            GLES20.glGetProgramiv(program, GLES20.GL_LINK_STATUS, status, 0)
            GLES20.glDeleteShader(vertex)
            GLES20.glDeleteShader(fragment)
            if (status[0] == 0) {
                Log.e(TAG, "VHS shader link failed: " + GLES20.glGetProgramInfoLog(program))
                GLES20.glDeleteProgram(program)
                return 0
            }
            return program
        }

        private fun compileShader(type: Int, source: String): Int {
            val shader = GLES20.glCreateShader(type)
            GLES20.glShaderSource(shader, source)
            GLES20.glCompileShader(shader)
            val status = IntArray(1)
            GLES20.glGetShaderiv(shader, GLES20.GL_COMPILE_STATUS, status, 0)
            if (status[0] == 0) {
                Log.e(TAG, "VHS shader compile failed: " + GLES20.glGetShaderInfoLog(shader))
                GLES20.glDeleteShader(shader)
                return 0
            }
            return shader
        }

        companion object {
            private const val TAG = "AmandiVHS"

            private val VERTEX_SHADER = """
                attribute vec2 aPosition;
                varying vec2 vUv;
                void main() {
                    vUv = (aPosition + 1.0) * 0.5;
                    gl_Position = vec4(aPosition, 0.0, 1.0);
                }
            """.trimIndent()

            // OpenGL ES 2.0 port of the original vhs-noise first pass.
            private val NOISE_FRAGMENT_SHADER = """
                precision mediump float;
                varying vec2 vUv;
                uniform vec2 uResolution;
                uniform float uTime;

                float rand(float x, float y) {
                    vec3 p = vec3(x, y, floor(uTime * 18.0));
                    return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 143758.5453);
                }

                void main() {
                    vec2 cell = floor(vUv * uResolution * 0.72);
                    float noise = rand(5.0 * cell.x, 5.0 * cell.y);
                    float nfx = 0.6 * rand(noise, cell.x) + 0.7;
                    float nfy = 0.6 * rand(noise, cell.y) + 0.7;
                    float nfz = 0.6 * rand(nfx, nfy) + 0.7;

                    float lowerTapeBand = pow(clamp(1.0125 - vUv.y, 0.0, 1.0), 8.0);
                    float threshold = min(0.77, 1.0 - 0.20 * sin(3.14159265 * lowerTapeBand));
                    float value = step(threshold, noise);

                    gl_FragColor = vec4(value * nfx, value * nfy, value * nfz, 1.0);
                }
            """.trimIndent()

            // Directional blur and VHS tracking artifacts adapted from pass_2.frag.
            private val COMPOSITE_FRAGMENT_SHADER = """
                precision mediump float;
                varying vec2 vUv;
                uniform vec2 uResolution;
                uniform float uTime;
                uniform sampler2D uNoise;

                float rand(vec2 p) {
                    vec3 q = vec3(p, floor(uTime * 12.0));
                    return fract(sin(dot(q, vec3(12.9898, 78.233, 37.719))) * 143758.5453);
                }

                void main() {
                    float row = floor(vUv.y * uResolution.y);
                    float rowSeed = rand(vec2(row, 7.0));
                    float tear = step(0.992, rowSeed);
                    float horizontalJump = (rand(vec2(row * 0.31, 19.0)) - 0.5) * 0.075 * tear;
                    vec2 uv = vec2(clamp(vUv.x + horizontalJump, 0.0, 1.0), vUv.y);

                    vec3 snow = texture2D(uNoise, uv).rgb;
                    float pixel = 1.0 / max(1.0, uResolution.x);
                    for (int i = 1; i <= 8; i++) {
                        float offset = float(i) * pixel * 1.35;
                        float weight = 1.0 / float(i);
                        snow += texture2D(uNoise, vec2(clamp(uv.x + offset, 0.0, 1.0), uv.y)).rgb * weight * 0.22;
                        snow += texture2D(uNoise, vec2(clamp(uv.x - offset, 0.0, 1.0), uv.y)).rgb * weight * 0.13;
                    }
                    snow = clamp(snow * 1.65, 0.0, 1.0);

                    vec3 base = vec3(40.0 / 255.0, 1.0 / 255.0, 133.0 / 255.0);
                    float scanline = 0.94 + 0.06 * sin(vUv.y * uResolution.y * 3.14159265);
                    float rowNoise = rand(vec2(floor(vUv.y * 150.0), 31.0));
                    float dropout = step(0.988, rowNoise);
                    float trackingRoll = 1.0 - smoothstep(0.0, 0.006, abs(vUv.y - fract(uTime * 0.12)));

                    vec3 color = base * scanline;
                    color += snow * vec3(0.48, 0.40, 0.72);
                    color += vec3(0.24, 0.19, 0.48) * dropout * 0.75;
                    color += vec3(0.12, 0.10, 0.28) * trackingRoll;

                    float lowerEdge = 1.0 - smoothstep(0.015, 0.11, vUv.y);
                    float headSwitch = step(0.975, rand(vec2(row, 83.0))) * lowerEdge;
                    color += vec3(0.18, 0.14, 0.37) * headSwitch;

                    float vignette = 0.94 + 0.06 * sin(vUv.y * 3.14159265);
                    color *= vignette;
                    gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
                }
            """.trimIndent()
        }
    }
}
