// Source-file mode with the exact Bob jar that built the bundle. Read the compiler's own protobuf.
import com.dynamo.graphics.proto.Graphics.ShaderDesc;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.HashSet;
import java.util.Set;

class BackendShaders {
    public static void main(String[] args) throws Exception {
        int count = 0;
        try (var files = Files.walk(Path.of("build/default"))) {
            for (Path path : files.filter(p -> p.toString().endsWith(".spc")).toList()) {
                var program = ShaderDesc.parseFrom(Files.readAllBytes(path));
                var gl = new HashSet<ShaderDesc.ShaderType>();
                var gpu = new HashSet<ShaderDesc.ShaderType>();
                for (var shader : program.getShadersList()) {
                    if (shader.getSource().isEmpty()) throw new IllegalStateException("Empty shader " + path);
                    switch (shader.getLanguage()) {
                        case LANGUAGE_GLES_SM300 -> gl.add(shader.getShaderType());
                        case LANGUAGE_WGSL -> gpu.add(shader.getShaderType());
                        default -> { }
                    }
                }
                var stages = Set.of(ShaderDesc.ShaderType.SHADER_TYPE_VERTEX, ShaderDesc.ShaderType.SHADER_TYPE_FRAGMENT);
                if (!gl.containsAll(stages) || (args[0].equals("dual") ? !gpu.containsAll(stages) : !gpu.isEmpty()))
                    throw new IllegalStateException(path + " GLES 300 " + gl + " WGSL " + gpu);
                count++;
            }
        }
        if (count == 0) throw new IllegalStateException("No compiled shader programs");
        System.out.println("Verified " + count + " shader programs for " + args[0]);
    }
}
