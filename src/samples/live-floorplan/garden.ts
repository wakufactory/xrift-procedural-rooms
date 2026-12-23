import { Builder, type Vec } from '../../compile/space.ts'

// 入口からも窓越しの奥行きが分かるよう、北側に木を植える。増築先に人がいても
// 木が突然出現しないように、最初から全区画分を外装の不透明バッチに入れておく。
export function garden(count:number, spacing:number, north:number) {
  const b = new Builder()
  const tau = Math.PI*2
  function tree(x:number,z:number,size:number,phase:number) {
    const h = 2.15
    b.cylinder([x,0,z],0.15,h+size,'#795842',{top:0.09,finish:'unlit',collision:true})
    b.disc([x,0.008,z],size*0.93,2,'#748f65','unlit',12)
    const ring = (i:number,y:number,r:number): Vec => {
      const a = tau*i/9+phase+y*0.38
      const radius = r*size*(1+0.12*Math.cos(3*a+phase))
      return [x+radius*Math.cos(a),h+size*y,z+radius*Math.sin(a)]
    }
    const levels = [[0,0],[0.16,0.7],[0.76,1],[1.42,0.8],[1.84,0.43],[1.98,0]]
    const shades = ['#385944','#446c50','#58845c','#72995e','#8ead69']
    for (let k=0;k<levels.length-1;k++) {
      const [y,r]=levels[k], [Y,R]=levels[k+1]
      for (let i=0;i<9;i++) {
        const a=ring(i,y,r), c=ring(i+1,y,r), d=ring(i,Y,R), e=ring(i+1,Y,R)
        if (r) b.triangle(a,d,c,shades[k],'unlit')
        if (R) b.triangle(c,d,e,shades[k],'unlit')
      }
    }
  }
  for (let i=0;i<count;i++) {
    tree(i*spacing+(i%2 ? 1.35 : -1.35),north-7-i%3,1.35+0.19*(i%3),i)
    tree(i*spacing+(i%2 ? -2.6 : 2.6),north-17+(i%3),2.1+0.18*(i%2),i+2)
  }
  return b.space
}
