import { Configuration } from 'webpack'
import { config_common } from './webpack.common.base'
import { merge } from 'webpack-merge'
import path from 'path'
import CopyPlugin from 'copy-webpack-plugin'

export const config_modelcompare_common: Configuration = {
	target: ['web'],
	entry: {
			// 'ModelCompare': './src/ModelCompare/ModelCompare.ts',
			'ModelCompare_Web': './src/ModelCompare/ModelCompare_Web.ts',
	},
	output: {
		library: {
			// type: 'umd',
			type: 'global',
		},
		filename: '[name].js',
		path: path.resolve(__dirname, '../dist/ModelCompare'),
	},
	externalsPresets: {
		node: true,
	},
	resolve: {
		alias: {
			// '@World': path.resolve(__dirname, 'world/ts/World.ts'),
		},
	},
	externals: {
		// three: 'commonjs2 three',
		// '@World': 'this @World',
	},
	module: {
		exprContextCritical: false,
		unknownContextCritical: false,
	},
	plugins: [
		new CopyPlugin({
			patterns: [
				{
					from: path.resolve(__dirname, "./ModelCompare/index.html"),
					to: path.resolve(__dirname, "../dist/ModelCompare"),
				},
			],
		}),
	]
	,
}
export default merge(config_common, config_modelcompare_common)
